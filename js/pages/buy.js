import { $, set, html, num, man, km, toast } from '../core/util.js';
import { configured } from '../core/firebase.js';
import * as api from '../core/public-api.js';
import { TESLA, STATUS, HISTORY, HV, HW, AP, fullName } from '../core/model.js';
import { wish, compare, drawWishCount, to } from '../core/site.js';
import { card } from '../core/card.js';
import { track, trackOnce } from '../core/track.js';

const PRICE = [['', '전체 가격'], ['0-3000', '3,000만원 이하'], ['3000-4000', '3,000~4,000만원'], ['4000-5000', '4,000~5,000만원'], ['5000-7000', '5,000~7,000만원'], ['7000-', '7,000만원 초과']];
const KM = [['', '전체 주행거리'], ['20000', '2만 km 이하'], ['50000', '5만 km 이하'], ['80000', '8만 km 이하'], ['100000', '10만 km 이하']];
const SORTS = { new: '최근 등록순', low: '낮은 가격순', high: '높은 가격순', km: '짧은 주행거리순', year: '연식 최신순', soh: '배터리 상태순' };
const t = v => v.createdAt?.toMillis?.() || 0;
const CMP = { new: (a, b) => t(b) - t(a), low: (a, b) => a.price - b.price, high: (a, b) => b.price - a.price, km: (a, b) => a.km - b.km, year: (a, b) => b.year - a.year, soh: (a, b) => (b.ev.soh ?? -1) - (a.ev.soh ?? -1) };
const KEYS = ['model', 'trim', 'price', 'year', 'km'];
const uniq = a => [...new Set(a)];

export default async function (root) {
  let cars = [], failed = false;
  set(root, html`<section class="pg pg--cars"><div class="pg__head"><h1>차량 구매</h1><p class="muted" id="cnt" aria-live="polite">차량을 불러오는 중입니다</p></div>
    <form class="filter" id="filter" aria-label="차량 조건"></form><div class="active" id="act"></div><div class="cards" id="cards"></div>
    <aside class="wantbox"><div><h2>원하는 차가 없나요</h2><p>모델과 예산을 알려주시면 맞는 차량이 들어올 때 연락드립니다.</p></div><span class="ctas"><a class="btn btn--light" href="${to('find/')}">나에게 맞는 차 찾기</a><a class="btn btn--line" href="${to('contact/?type=want')}">희망 매물 신청</a></span></aside></section>
    <div class="cmpbar" id="cmpbar" hidden></div>`);
  if (configured) try { cars = await api.getListed(); } catch (e) { console.error(e); failed = true; }
  const q = new URLSearchParams(location.search), st = { model: '', trim: '', price: '', year: '', km: '', sort: 'new', wish: q.get('wish') === '1' };
  for (const k of [...KEYS, 'sort']) if (q.get(k)) st[k] = q.get(k).slice(0, 40);
  if (!SORTS[st.sort]) st.sort = 'new';
  // 판매되거나 내려간 차량은 비교 목록에서 정리한다
  if (!failed && configured) { const ids = new Set(cars.map(c => c.id)); compare.list().forEach(i => ids.has(i) || compare.set(i, false)); }

  const models = uniq([...Object.keys(TESLA).filter(m => cars.some(c => c.model === m)), ...cars.map(c => c.model)]);
  const ok = c => {
    const [lo, hi] = st.price.split('-');
    return (!st.model || c.model === st.model) && (!st.trim || c.trim === st.trim) && (!st.price || (c.price > (+lo || 0) && (!hi || c.price <= +hi)))
      && (!st.year || c.year >= +st.year) && (!st.km || c.km <= +st.km) && (!st.wish || wish.has(c.id));
  };
  const opts = (list, v) => html`${list.map(([k, l]) => html`<option value="${k}" ${String(k) === v ? html`selected` : ''}>${l}</option>`)}`;
  const priceLabel = v => PRICE.find(x => x[0] === v)?.[1] || `${num(v.split('-')[1] || 0)}만원 이하`;
  const f = $('#filter');
  function drawFilter() {
    const trims = uniq(cars.filter(c => !st.model || c.model === st.model).map(c => c.trim)).sort(), ys = uniq(cars.map(c => c.year)).sort((a, b) => b - a);
    const P = PRICE.some(x => x[0] === st.price) ? PRICE : [...PRICE, [st.price, priceLabel(st.price)]], K = KM.some(x => x[0] === st.km) ? KM : [...KM, [st.km, `${num(st.km)}km 이하`]];
    set(f, html`<div class="chips" role="group" aria-label="모델">${[['', '전체'], ...(models.length ? models : Object.keys(TESLA)).map(m => [m, m])].map(([k, l]) => html`<button type="button" data-model="${k}" aria-pressed="${st.model === k}">${l}</button>`)}</div>
      <div class="filter__row"><label><span class="sr">가격대</span><select name="price">${opts(P, st.price)}</select></label><label><span class="sr">등급</span><select name="trim">${opts([['', '전체 등급'], ...trims.map(x => [x, x])], st.trim)}</select></label><label><span class="sr">연식</span><select name="year">${opts([['', '전체 연식'], ...ys.map(y => [y, `${y}년 이후`])], st.year)}</select></label><label><span class="sr">주행거리</span><select name="km">${opts(K, st.km)}</select></label><label><span class="sr">정렬</span><select name="sort">${opts(Object.entries(SORTS), st.sort)}</select></label></div>`);
  }
  let T;
  function logSearch(n) {
    clearTimeout(T);
    const c = Object.fromEntries(KEYS.filter(k => st[k]).map(k => [k, st[k]])); if (!Object.keys(c).length) return;
    T = setTimeout(() => { const k = JSON.stringify(c); trackOnce('search', k, { page: 'buy', q: c, n }); if (!n) trackOnce('empty', k, { page: 'buy', q: c }); }, 1500);
  }
  function draw(user) {
    const list = cars.filter(ok).sort((a, b) => (a.status === 'contract') - (b.status === 'contract') || CMP[st.sort](a, b));
    $('#cnt').textContent = failed || !cars.length ? '' : `${st.wish ? '관심 차량 ' : ''}${list.length}대`;
    const act = KEYS.filter(k => k !== 'model' && st[k]).map(k => [k, k === 'price' ? priceLabel(st.price) : k === 'km' ? `${num(st.km)}km 이하` : k === 'year' ? `${st.year}년 이후` : st[k]]);
    if (st.wish) act.push(['wish', '관심 차량만']);
    set($('#act'), html`${act.map(([k, l]) => html`<button type="button" data-clear="${k}" aria-label="${l} 조건 해제">${l} ✕</button>`)}`);
    f.hidden = !cars.length;
    set($('#cards'), failed ? html`<div class="empty" role="alert"><b>차량 정보를 불러오지 못했습니다</b><button type="button" data-reload>다시 시도</button></div>`
      : list.length ? html`${list.map((v, i) => card(v, { compare: true, eager: i < 2 }))}`
      : html`<div class="empty"><b>${!cars.length ? (configured ? '현재 등록된 판매 차량이 없습니다' : '판매 준비 중입니다') : st.wish ? '담아 둔 관심 차량이 없습니다' : '조건에 맞는 차가 없습니다'}</b>${cars.length ? html`<button type="button" data-reset>전체 차량 보기</button>` : '차량이 준비되면 이곳에 공개합니다.'}</div>`);
    const p = new URLSearchParams(); [...KEYS, 'sort'].forEach(k => { if (st[k] && !(k === 'sort' && st[k] === 'new')) p.set(k, st[k]); }); if (st.wish) p.set('wish', 1);
    if (user) history.replaceState(null, '', String(p) ? '?' + p : location.pathname);
    drawCmp(); if (!failed && cars.length && !st.wish) logSearch(list.length);
  }
  function drawCmp() {
    const n = compare.size(), b = $('#cmpbar'); b.hidden = !n; document.body.classList.toggle('has-cmp', n > 0);
    set(b, html`<span>비교할 차량 ${n}대</span><button class="btn btn--line" type="button" data-cmpclear>비우기</button><button class="btn btn--red" type="button" data-cmpopen ${n < 2 ? html`disabled` : ''}>비교하기</button>`);
  }
  function openCompare() {
    const vs = compare.list().map(i => cars.find(c => c.id === i)).filter(Boolean); track('compare', { page: 'buy', n: vs.length });
    const unk = html`<span class="muted">미확인</span>`;
    const R = [['가격', v => html`<b>${man(v.price)}</b>`], ['판매 상태', v => STATUS[v.status]], ['연식', v => `${v.year}년`], ['주행거리', v => km(v.km)], ['구동 방식', v => v.drive || '-'],
      ['배터리 건강도', v => v.ev.soh != null ? `${v.ev.soh}%` : unk], ['하드웨어', v => v.tesla.hw === 'unknown' ? unk : HW[v.tesla.hw]], ['주행 보조', v => v.tesla.ap === 'unknown' ? unk : AP[v.tesla.ap]],
      ...['accident', 'flood', 'usage'].map(k => [HISTORY[k], v => v.condition[k].v === 'unknown' ? unk : HV[v.condition[k].v]]), ['외장 색상', v => v.extColor || '-'], ['', v => html`<a class="btn btn--line" href="${to('car/?id=' + v.id)}">자세히</a>`]];
    const d = document.createElement('dialog'); d.className = 'cmp'; d.setAttribute('aria-label', '차량 비교');
    set(d, html`<div class="cmp__top"><h2>차량 비교</h2><button type="button" data-x aria-label="닫기">✕</button></div><div class="cmp__scroll"><table><thead><tr><td></td>${vs.map(v => html`<th scope="col"><img src="${api.urls(v.id, v.cover.mid).s}" alt=""><span>${fullName(v)}</span></th>`)}</tr></thead><tbody>${R.map(([l, fn]) => html`<tr><th scope="row">${l}</th>${vs.map(v => html`<td>${fn(v)}</td>`)}</tr>`)}</tbody></table></div><p class="muted">미확인은 아직 확인하지 않은 항목이며, 이력이 없다는 뜻이 아닙니다.</p>`);
    document.body.append(d); d.onclick = e => { if (e.target === d || e.target.closest('[data-x]')) d.close(); }; d.onclose = () => d.remove(); d.showModal();
  }
  f.addEventListener('change', e => { st[e.target.name] = e.target.value; draw(1); });
  f.onsubmit = e => e.preventDefault();
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('model' in d) { st.model = d.model; st.trim = ''; drawFilter(); draw(1); $(`#filter [data-model="${CSS.escape(d.model)}"]`)?.focus({ preventScroll: true }); }
    else if (d.clear) { st[d.clear] = d.clear === 'wish' ? false : ''; drawFilter(); draw(1); }
    else if ('reset' in d) { Object.assign(st, { model: '', trim: '', price: '', year: '', km: '', wish: false }); drawFilter(); draw(1); }
    else if ('reload' in d) location.reload();
    else if (d.wish) { const on = !wish.has(d.wish); wish.set(d.wish, on); if (on) track('wish', { page: 'buy', v: d.wish }); drawWishCount(); draw(); $(`[data-wish="${d.wish}"]`)?.focus({ preventScroll: true }); }
    else if (d.cmp) { const on = !compare.has(d.cmp); if (on && compare.size() >= 3) return toast('비교는 3대까지 할 수 있습니다'); compare.set(d.cmp, on); draw(); $(`[data-cmp="${d.cmp}"]`)?.focus({ preventScroll: true }); }
    else if ('cmpclear' in d) { compare.list().forEach(i => compare.set(i, false)); draw(); }
    else if ('cmpopen' in d) location.href = to('compare/?ids=' + compare.list().slice(0, 3).join(','));
  });
  drawFilter(); draw();
}
