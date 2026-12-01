import { $, $$, html, set, man, km, num, dateText, toMs, copyText, toast, raw } from '../../js/core/util.js';
import { STATUS, STATUS_ORDER, fullName, priceWarning, canFeature } from '../../js/core/model.js';
import { mediaPath } from '../../js/core/firebase.js';
import * as api from './api.js';
import { hydrate, modal, confirmBox, busy, openPreview, opts } from './ui.js';

const FILTERS = { all: '전체', preparing: '판매 준비 중', available: '판매 가능', contract: '계약 진행', sold: '판매 완료', public: '공개 중', private: '비공개', trash: '휴지통' };
const match = { all: () => true, public: v => v.published, private: v => !v.published };
const SORTS = { created: '최근 등록순', updated: '최근 수정순', low: '가격 낮은순', high: '가격 높은순', km: '주행거리 낮은순', year: '연식 최신순', status: '판매 상태순' };
const inf = (x, d = Infinity) => x ?? d;
const CMP = {
  created: (a, b) => toMs(b.createdAt) - toMs(a.createdAt), updated: (a, b) => toMs(b.updatedAt) - toMs(a.updatedAt),
  low: (a, b) => inf(a.price) - inf(b.price), high: (a, b) => inf(b.price, -1) - inf(a.price, -1), km: (a, b) => inf(a.km) - inf(b.km),
  year: (a, b) => inf(b.year, 0) - inf(a.year, 0), status: (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status),
};
export const publicLink = id => new URL(`../car/?id=${id}`, location.href.split('#')[0]).href;

export async function previewSaved(id) {
  const [x, dealer, home] = await Promise.all([api.loadVehicle(id), api.dealerWithUrl(), api.getHome()]);
  const media = await api.mediaWithUrls(id, x.media);
  openPreview(`${fullName(x.vehicle)} 고객 화면`, () => ({ vehicle: x.vehicle, media, dealer, home }));
}
// 상태 변경은 어디서 하든 같은 확인 절차를 거친다
export async function confirmStatus(v, to) {
  if (to === 'contract') return confirmBox('계약 진행으로 변경', '실제 고객과 계약을 협의하고 있는 경우에만 사용하세요. 고객 화면에는 바로 구매할 수 없다고 안내되고 대기 문의만 가능합니다.', '변경');
  if (to === 'sold') return confirmBox('판매 완료 처리', '판매 목록과 추천 차량에서 제외됩니다. 이미 보낸 링크에서는 판매 완료로 안내되며 차량번호 표시는 중단됩니다.', '판매 완료');
  if (to === 'preparing' && v.published) return confirmBox('판매 준비 중으로 변경', '고객용 홈페이지에서 비공개로 전환됩니다.', '변경');
  return true;
}
let plates = null; // 관리자 검색 전용 차량번호
async function loadPlates(list) {
  if (plates) return plates;
  const rows = await Promise.all(list.map(v => api.loadPlate(v.id).then(p => [v.id, p]).catch(() => [v.id, ''])));
  return plates = new Map(rows);
}

export default async function (box, { q, alive, label = '보유 차량' }) {
  let list = await api.listVehicles(); plates = null;
  const st = { f: FILTERS[q.get('f')] ? q.get('f') : 'all', real: q.get('real') === '1', text: '', sort: q.get('f') === 'sold' ? 'updated' : 'created' };
  const feats = new Set((await api.listFeatured()).map(f => f.id));
  set(box, html`<div class="ph"><h1>${label}</h1><a class="btn btn--main" href="#/vehicles/new">신규 차량 등록</a></div>
    <div class="tabs" role="group" aria-label="차량 분류" id="tabs"></div>
    <div class="tools"><label class="search"><span class="sr">차량 검색</span><input id="q" type="search" placeholder="모델, 등급, 연식, 색상, 관리번호, 차량번호" autocomplete="off"></label>
      <label><span class="sr">정렬</span><select id="sort">${opts(SORTS, st.sort)}</select></label>
      <label class="chk"><input type="checkbox" id="real" ${st.real ? raw('checked') : ''}> 테스트 차량 제외</label></div>
    <p class="muted" id="cnt" aria-live="polite"></p><div class="vlist" id="vl"></div>`);
  const base = () => list.filter(v => !st.real || !v.isTest);
  const inTab = (v, f) => f === 'trash' ? !!v.deletedAt : !v.deletedAt && (match[f] ? match[f](v) : v.status === f);

  const item = v => html`<article class="vc vc--${v.status} ${v.isTest ? 'vc--test' : ''}" data-id="${v.id}">
    <a class="vc__img" href="#/vehicles/${v.id}" tabindex="-1" aria-hidden="true">${v.cover ? html`<img data-path="${mediaPath(v.id, v.cover.mid, 's')}" alt="" loading="lazy">` : html`<span>사진 없음</span>`}</a>
    <div class="vc__main"><p class="vc__tags"><span class="st st--${v.status}">${STATUS[v.status]}</span>${v.deletedAt ? '' : html`<span class="${v.published ? 'good' : 'muted'}">${v.published ? '공개 중' : '비공개'}</span>`}${feats.has(v.id) ? html`<span>추천</span>` : ''}${v.arrival ? html`<span>신규 입고</span>` : ''}${v.stage === 'draft' ? html`<span class="warn">임시 저장</span>` : ''}${v.isTest ? html`<span class="warn">테스트 차량</span>` : ''}</p>
      <h2><a href="#/vehicles/${v.id}">${v.make} ${fullName(v)}</a></h2>
      <p class="vc__meta">${[v.stockNo, v.year ? `${v.year}년` : '', v.km != null ? km(v.km) : '', v.extColor].filter(Boolean).join(', ')}</p></div>
    <p class="vc__price">${man(v.price)}</p>
    <div class="vc__act">${v.deletedAt ? html`<button class="btn" data-a="restore">복원</button><button class="btn btn--bad" data-a="destroy">영구 삭제</button>`
      : html`<button class="btn" data-a="preview">미리보기</button><button class="btn" data-a="copy">링크 복사</button><a class="btn" href="#/vehicles/${v.id}">수정</a><button class="btn" data-a="status">판매 상태</button><button class="btn btn--icon" data-a="more" aria-label="추가 설정">⋯</button>`}</div></article>`;

  function draw() {
    const b = base();
    set($('#tabs', box), html`${Object.entries(FILTERS).map(([k, l]) => html`<button type="button" data-f="${k}" aria-pressed="${st.f === k}">${l} <b>${b.filter(v => inTab(v, k)).length}</b></button>`)}`);
    const words = st.text.toLowerCase().split(/\s+/).filter(Boolean);
    const hay = v => [v.make, v.make === 'Tesla' ? '테슬라' : '', v.model, v.trim, v.year, v.extColor, v.intColor, v.stockNo, plates?.get(v.id)?.replace(/\s/g, '')].filter(Boolean).join(' ').toLowerCase();
    const rows = b.filter(v => inTab(v, st.f)).filter(v => { const h = hay(v), flat = h.replace(/\s/g, ''); return words.every(w => h.includes(w) || flat.includes(w)); }).sort((a, c) => CMP[st.sort](a, c) || toMs(c.createdAt) - toMs(a.createdAt));
    $('#cnt', box).textContent = `${rows.length}대`;
    set($('#vl', box), rows.length ? html`${rows.map(item)}` : html`<p class="note">${st.text ? '검색 결과가 없습니다.' : st.f === 'all' ? '등록된 차량이 없습니다.' : `${FILTERS[st.f]} 차량이 없습니다.`}</p>`);
    hydrate($('#vl', box));
  }
  const reload = async () => { list = await api.listVehicles(); feats.clear(); (await api.listFeatured()).forEach(f => feats.add(f.id)); if (alive()) draw(); };
  const act = async (fn, ok) => { try { await fn(); toast(ok, 'good'); await reload(); return true; } catch (e) { console.error(e); toast(api.errText(e), 'bad'); return false; } };

  async function statusBox(v) {
    const d = modal(html`<div class="modal__in"><h2>판매 상태 변경</h2><p class="muted">${fullName(v)}</p><div class="pickst">${Object.entries(STATUS).map(([k, l]) => html`<button type="button" class="st st--${k}" data-s="${k}" aria-pressed="${v.status === k}">${l}</button>`)}</div><div id="hist"></div><div class="modal__btns"><button class="btn" data-close type="button">닫기</button></div></div>`, 'modal--sm');
    api.history(v.id).then(h => { if (h.length) set($('#hist', d), html`<h3>변경 이력</h3><ul class="hist">${h.slice(0, 8).map(x => html`<li>${dateText(x.at)} <b>${x.from ? `${STATUS[x.from]} → ` : ''}${STATUS[x.to]}</b></li>`)}</ul>`); }).catch(() => {});
    $$('[data-s]', d).forEach(b => b.onclick = async () => { const s = b.dataset.s; if (s === v.status) return; if (!await confirmStatus(v, s)) return; if (await act(() => api.quick(v.id, { status: s }), `${STATUS[s]}(으)로 변경했습니다`)) d.close(); });
  }
  function priceBox(v) {
    const d = modal(html`<form class="modal__in"><h2>판매 가격 수정</h2><p class="muted">${fullName(v)}</p><label class="f"><span>판매 가격</span><span class="unit"><input name="p" inputmode="numeric" value="${v.price ?? ''}" required><i>만원</i></span><small class="hint"></small></label><div class="modal__btns"><button class="btn" data-close type="button">취소</button><button class="btn btn--main">저장</button></div></form>`, 'modal--sm');
    const f = $('form', d), read = () => { const n = f.p.value.replace(/[^\d]/g, ''); return n === '' ? null : +n; };
    const hint = () => { const n = read(), w = priceWarning(n); $('.hint', f).textContent = w || (n ? `${num(n * 10000)}원` : ''); $('.hint', f).classList.toggle('warn', !!w); };
    f.p.oninput = hint; hint(); f.p.select();
    f.onsubmit = async e => { e.preventDefault(); const n = read(); if (!n) return toast('가격을 입력해 주세요', 'bad'); const w = priceWarning(n); if (w && !await confirmBox('가격을 확인해 주세요', `${num(n)}만원 (${num(n * 10000)}원). ${w}`, '이 가격으로 저장')) return; if (await busy($('.btn--main', f), '저장 중', () => act(() => api.quick(v.id, { price: n }), '가격을 수정했습니다'))) d.close(); };
  }
  function moreBox(v) {
    const d = modal(html`<div class="modal__in"><h2>추가 설정</h2><p class="muted">${fullName(v)}</p><div class="menu">
      <button type="button" data-m="price">판매 가격 수정</button><button type="button" data-m="pub">${v.published ? '비공개로 전환' : '고객용 홈페이지에 공개'}</button>
      <button type="button" data-m="feat">${feats.has(v.id) ? '추천 차량에서 제외' : '추천 차량에 추가'}</button>
      <button type="button" data-m="arr">${v.arrival ? '신규 입고 표시 해제' : '신규 입고로 표시'}</button>
      <button type="button" data-m="del" class="bad">삭제</button></div><div class="modal__btns"><button class="btn" data-close type="button">닫기</button></div></div>`, 'modal--sm');
    d.addEventListener('click', async e => {
      const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return; d.close();
      if (m === 'price') priceBox(v);
      if (m === 'pub') { if (v.published) { if (await confirmBox('비공개로 전환', '고객 화면과 공유 링크에서 볼 수 없게 됩니다.', '비공개')) act(() => api.quick(v.id, { published: false }), '비공개로 전환했습니다'); } else if (await confirmBox('홈페이지에 공개', '누구나 이 차량을 볼 수 있게 됩니다. 미리보기로 확인한 뒤 공개해 주세요.', '공개')) act(() => api.quick(v.id, { published: true }), '공개했습니다'); }
      if (m === 'feat') { if (!feats.has(v.id) && !canFeature(v)) return toast('판매 가능하고 공개 중인 차량만 추천할 수 있습니다', 'bad'); act(() => api.quick(v.id, {}, !feats.has(v.id)), feats.has(v.id) ? '추천에서 제외했습니다' : '추천에 추가했습니다'); }
      if (m === 'arr') act(() => api.quick(v.id, { arrival: !v.arrival }), v.arrival ? '신규 입고 표시를 해제했습니다' : '신규 입고로 표시했습니다');
      if (m === 'del' && await confirmBox('차량 삭제', `${fullName(v)} (${v.stockNo})을 휴지통으로 옮깁니다. 공유 링크도 열리지 않습니다. 휴지통에서 복원할 수 있습니다.`, '휴지통으로 이동', true)) act(() => api.trash(v.id), '휴지통으로 옮겼습니다');
    });
  }
  box.addEventListener('click', async e => {
    const f = e.target.closest('[data-f]'); if (f) { st.f = f.dataset.f; return draw(); }
    const b = e.target.closest('[data-a]'); if (!b) return;
    const v = list.find(x => x.id === b.closest('[data-id]').dataset.id); if (!v) return;
    const a = b.dataset.a;
    if (a === 'preview') try { await busy(b, '여는 중', () => previewSaved(v.id)); } catch (x) { toast(api.errText(x), 'bad'); }
    if (a === 'copy') { const l = publicLink(v.id); if (!await copyText(l)) return toast(`복사하지 못했습니다. ${l}`, 'bad'); toast(v.published ? '고객용 링크를 복사했습니다' : '링크를 복사했습니다. 비공개 차량이라 공개 전까지 고객은 볼 수 없습니다', v.published ? 'good' : ''); }
    if (a === 'status') statusBox(v);
    if (a === 'more') moreBox(v);
    if (a === 'restore') act(() => api.restore(v.id), '비공개 상태로 복원했습니다');
    if (a === 'destroy' && await confirmBox('영구 삭제', `${fullName(v)} (${v.stockNo})의 정보와 사진을 모두 지웁니다. 되돌릴 수 없습니다.`, '영구 삭제', true)) act(() => api.destroy(v.id), '영구 삭제했습니다');
  });
  let T; $('#q', box).oninput = e => { st.text = e.target.value; clearTimeout(T); T = setTimeout(async () => { if (st.text && !plates) await loadPlates(list); if (alive()) draw(); }, 180); };
  $('#sort', box).onchange = e => { st.sort = e.target.value; draw(); };
  $('#real', box).onchange = e => { st.real = e.target.checked; draw(); };
  draw();
}
