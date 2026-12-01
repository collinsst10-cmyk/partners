import { $, $$, html, set, man, toast, raw } from '../../js/core/util.js';
import { STATUS, fullName, canFeature } from '../../js/core/model.js';
import { mediaPath } from '../../js/core/firebase.js';
import * as api from './api.js';
import { hydrate, sortable, guard, busy, modal } from './ui.js';
import { previewSaved } from './vehicles.js';

const MAX = 12;
const IDEAS = ['합리적인 첫 테슬라', '가족을 위한 선택', '출퇴근에 적합한 전기차', '장거리 주행을 고려한 선택', '프리미엄 퍼포먼스'];
export default async function (box, { alive }) {
  const [vs, fs] = await Promise.all([api.listVehicles(), api.listFeatured()]);
  let rows = fs.filter(f => vs.some(v => v.id === f.id)), removed = [], dirty = false;
  const V = id => vs.find(v => v.id === id);
  guard.dirty = () => dirty && alive() && box.isConnected;
  set(box, html`<div class="ph"><div><h1>추천 차량 관리</h1><p class="muted">PARTNERS SELECT. 판매 가능하고 공개 중인 차량만 HOME에 나옵니다. 최대 ${MAX}대.</p></div><div class="ph__btns"><span class="warn" id="dirty" hidden>저장 안 됨</span><button class="btn" type="button" id="add">차량 추가</button><button class="btn btn--main" type="button" id="save">저장</button></div></div>
    <datalist id="ideas">${IDEAS.map(i => html`<option value="${i}">`)}</datalist><div class="flist" id="fl"></div>`);
  const mark = () => { dirty = true; $('#dirty', box).hidden = false; };
  function draw() {
    set($('#fl', box), rows.length ? html`${rows.map((r, i) => { const v = V(r.id), ok = canFeature(v); return html`<article class="fr" data-id="${r.id}"><button type="button" class="fr__drag" aria-label="끌어서 순서 변경">⠿</button>
      ${v.cover ? html`<img data-path="${mediaPath(v.id, v.cover.mid, 's')}" alt="">` : html`<i class="noimg"></i>`}
      <div class="fr__m"><p><b>${fullName(v)}</b> <span class="st st--${v.status}">${STATUS[v.status]}</span></p><p class="muted">${v.stockNo}, ${man(v.price)}${ok ? '' : html`, <span class="warn">${v.published ? '' : '비공개라 '}HOME에 나오지 않음</span>`}</p>
        <div class="fr__f"><label class="f"><span>추천 제목</span><input data-k="title" list="ideas" maxlength="40" value="${r.title}"></label><label class="f"><span>추천 문구</span><input data-k="copy" maxlength="80" value="${r.copy}"></label></div></div>
      <div class="fr__b"><label class="sw"><input type="checkbox" data-k="visible" ${r.visible !== false ? raw('checked') : ''}><i></i><span>HOME 노출</span></label><div><button type="button" class="icon" data-a="up" aria-label="위로" ${i ? '' : raw('disabled')}>▲</button><button type="button" class="icon" data-a="down" aria-label="아래로" ${i < rows.length - 1 ? '' : raw('disabled')}>▼</button><button type="button" class="btn" data-a="pv">미리보기</button><button type="button" class="btn btn--bad" data-a="rm">제외</button></div></div></article>`; })}` : html`<p class="note">추천 차량이 없습니다. 판매 가능하고 공개 중인 차량을 추가하세요.</p>`);
    hydrate($('#fl', box));
  }
  sortable($('#fl', box), '.fr', '.fr__drag', ids => { const b = rows.map(r => r.id).join(); rows = ids.map(i => rows.find(r => r.id === i)); if (rows.map(r => r.id).join() !== b) mark(); draw(); });
  box.addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; const r = rows.find(x => x.id === e.target.closest('[data-id]').dataset.id); r[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; mark(); });
  box.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]'); if (!a) return; const id = a.closest('[data-id]').dataset.id, i = rows.findIndex(r => r.id === id), k = a.dataset.a;
    if (k === 'up' && i > 0) [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]]; else if (k === 'down' && i < rows.length - 1) [rows[i + 1], rows[i]] = [rows[i], rows[i + 1]];
    else if (k === 'rm') { rows.splice(i, 1); removed.push(id); } else if (k === 'pv') { try { await busy(a, '여는 중', () => previewSaved(id)); } catch (x) { toast(api.errText(x), 'bad'); } return; } else return;
    mark(); draw();
  });
  $('#add', box).onclick = () => {
    if (rows.length >= MAX) return toast(`추천은 최대 ${MAX}대까지 등록할 수 있습니다`, 'bad');
    const can = vs.filter(v => canFeature(v) && !rows.some(r => r.id === v.id));
    const d = modal(html`<div class="modal__in"><h2>추천 차량 추가</h2><input id="fq" type="search" placeholder="모델, 등급, 관리번호" aria-label="차량 검색"><ul class="lines lines--pick" id="fp"></ul><div class="modal__btns"><button class="btn" data-close type="button">닫기</button></div></div>`);
    const L = () => { const w = $('#fq', d).value.toLowerCase(); const l = can.filter(v => `${fullName(v)} ${v.stockNo} ${v.year} ${v.extColor}`.toLowerCase().includes(w)); set($('#fp', d), l.length ? html`${l.map(v => html`<li><button type="button" data-p="${v.id}"><img data-path="${mediaPath(v.id, v.cover.mid, 's')}" alt=""><span><b>${fullName(v)}</b><small>${v.stockNo}, ${v.year}년</small></span><em>${man(v.price)}</em></button></li>`)}` : html`<li class="muted">${can.length ? '검색 결과가 없습니다.' : '추가할 수 있는 차량이 없습니다. 판매 가능하고 공개 중인 차량만 추가할 수 있습니다.'}</li>`); hydrate(d); };
    $('#fq', d).oninput = L; L();
    d.addEventListener('click', e => { const p = e.target.closest('[data-p]'); if (!p) return; rows.push({ id: p.dataset.p, title: '', copy: '', visible: true }); removed = removed.filter(i => i !== p.dataset.p); mark(); draw(); d.close(); });
  };
  $('#save', box).onclick = e => busy(e.currentTarget, '저장 중', async () => { try { await api.saveFeatured(rows, removed); removed = []; dirty = false; $('#dirty', box).hidden = true; toast('저장했습니다. HOME에 반영됩니다', 'good'); } catch (x) { console.error(x); toast(api.errText(x), 'bad'); } });
  draw();
}
