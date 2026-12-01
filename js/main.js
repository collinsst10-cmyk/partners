import { $, $$, set, html, raw, num, man, km } from './core/util.js';
import { configured } from './core/firebase.js';
import * as api from './core/public-api.js';
import { fullName, canFeature, isArrival, homeSections, menuOn } from './core/model.js';
import { dealerBlock } from './core/detail.js';
import { boot, wish, drawWishCount, ctaButtons, to } from './core/site.js';
import { card, pic } from './core/card.js';
import { video, review } from './core/blocks.js';
import { track } from './core/track.js';

const MODELS = ['Model 3', 'Model Y', 'Model S', 'Model X'], HOME_MAX = 6;
const won = n => Math.round(n).toLocaleString('ko-KR');
let CARS = [], failed = false;
const DEFAULTS = { model: 'all', sort: 'new' };
const state = { ...DEFAULTS };

/* 할부 공식: 원리금 균등 */
function monthly(priceMan, downPct, rate, term) {
  const loan = priceMan * 10000 * (1 - downPct / 100), r = rate / 1200;
  return { loan, pay: loan * r / (1 - Math.pow(1 + r, -term)) };
}

/* 매물 */
const t = v => v.createdAt?.toMillis?.() || 0;
const SORT = {
  new: (a, b) => t(b) - t(a),
  low: (a, b) => a.price - b.price,
  km: (a, b) => a.km - b.km,
  soh: (a, b) => (b.ev.soh ?? -1) - (a.ev.soh ?? -1), // 미확인은 뒤로
};
const link = v => `car/?id=${v.id}`;

function render() {
  const box = $('#cards'), any = CARS.length > 0;
  for (const id of ['#invHead', '#chips', '#finder']) $(id).hidden = !any;
  if (!any) {
    $('#allCars').hidden = true;
    return set(box, failed
      ? html`<div class="empty" role="alert"><b>차량 정보를 불러오지 못했습니다</b>인터넷 연결을 확인한 뒤 다시 시도해 주세요.<br><button type="button" data-reload>다시 시도</button></div>`
      : html`<div class="empty"><b>${configured ? '현재 등록된 판매 차량이 없습니다' : '판매 준비 중입니다'}</b>차량이 준비되면 이곳에 공개합니다.</div>`);
  }
  const list = CARS.filter(c => state.model === 'all' || c.model === state.model)
    .sort((a, b) => (a.status === 'contract') - (b.status === 'contract') || SORT[state.sort](a, b));

  $('#invCount').textContent = `${list.length}대`;
  set(box, html`${list.slice(0, HOME_MAX).map(v => card(v))}`);
  $('#allCars').hidden = false;
  $('#allCars a').textContent = list.length > HOME_MAX ? `${state.model === 'all' ? '전체 차량' : state.model} ${list.length}대 보기` : '조건으로 찾아보기';
  $('#allCars a').href = to(state.model === 'all' ? 'cars/' : `cars/?model=${encodeURIComponent(state.model)}`);
  const models = [...new Set(CARS.map(c => c.model))].sort((a, b) => MODELS.indexOf(a) - MODELS.indexOf(b));
  set($('#chips'), html`${['all', ...models].map(m => html`<button type="button" data-model="${m}" aria-pressed="${state.model === m}">${m === 'all' ? '전체' : m}</button>`)}`);
  $('#sort').value = state.sort;
}

// 다시 그린 뒤에도 키보드 포커스를 유지
function rerender(focusSel) { render(); if (focusSel) $(focusSel)?.focus({ preventScroll: true }); }
const goInventory = () => $('#inventory').scrollIntoView();

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.wish) { const on = !wish.has(d.wish); wish.set(d.wish, on); if (on) track('wish', { page: 'home', v: d.wish }); drawWishCount(); rerender(`[data-wish="${d.wish}"]`); }
  else if (d.model) { state.model = d.model; rerender(`#chips [data-model="${CSS.escape(d.model)}"]`); }
  else if (d.lineup) { Object.assign(state, DEFAULTS, { model: d.lineup }); render(); goInventory(); }
  else if ('reload' in d) location.reload();
  else if (d.calc) { $('#finForm').price.value = d.calc; updateFinance(); $('#finance').scrollIntoView(); }
});
$('#sort').addEventListener('change', e => { state.sort = e.target.value; render(); });
$('#finder').addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, p = new URLSearchParams();
  if (f.model.value !== 'all') p.set('model', f.model.value);
  if (+f.budget.value) p.set('price', '0-' + f.budget.value);
  if (+f.km.value) p.set('km', f.km.value);
  location.href = to('cars/' + (String(p) ? '?' + p : ''));
});

/* 추천, 라인업 */
function renderSelect(featured, home) {
  const rows = !off.has('select') ? featured.map(f => ({ f, v: CARS.find(c => c.id === f.id) })).filter(x => x.v && canFeature(x.v)) : [];
  $('#select').hidden = !rows.length;
  set($('#selectList'), html`${rows.map(({ f, v }, i) => html`<a class="pick" href="${link(v)}">${pic(v, '(min-width:700px) 560px, 84vw', i === 0)}
    <h3>${f.title || fullName(v)}</h3>${f.copy ? html`<p>${f.copy}</p>` : ''}<p><b>${man(v.price)}</b>${f.title ? fullName(v) + ', ' : ''}${v.year}년, ${km(v.km)}</p></a>`)}`);
}
function renderArrival() {
  const rows = off.has('arrival') ? [] : CARS.filter(isArrival).sort(SORT.new).slice(0, 8);
  $('#arrival').hidden = !rows.length;
  set($('#arrivalList'), html`${rows.map(v => html`<a class="pick pick--sm" href="${link(v)}">${pic(v, '(min-width:700px) 340px, 68vw')}<h3>${fullName(v)}</h3><p><b>${man(v.price)}</b>${v.year}년, ${km(v.km)}</p></a>`)}`);
}
function renderLineup() {
  const color = { 'Model 3': 'red', 'Model Y': 'white', 'Model S': 'silver', 'Model X': 'white' };
  const rows = MODELS.map(m => [m, CARS.filter(c => c.model === m).length]).filter(x => x[1]);
  if (rows.length < 2 || off.has('lineup')) { $('#lineup').hidden = true; return; } // 모델이 하나뿐이면 구역을 보이지 않는다
  $('#lineup').hidden = false;
  set($('#lineupGrid'), html`${rows.map(([m, n]) => html`<button type="button" data-lineup="${m}">${raw(window.carSVG(m, color[m]))}<b>${m}</b><span>매물 ${n}대</span></button>`)}`);
}
$$('[data-car]').forEach(el => { el.innerHTML = window.carSVG(el.dataset.car, el.dataset.color); });

/* 브랜드, 배너, 딜러 */
function applyHome(h) {
  $('#heroTitle').textContent = h.heroTitle; $('#heroSub').textContent = h.heroSub; $('#heroSub').hidden = !h.heroSub;
  document.title = `${h.brandName} | 테슬라 중고차 전문`;
}
function applyBanners(list) {
  if (!list.length) return;
  const box = $('#heroBanner'), reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const img = b => { const i = new Image(); i.alt = ''; i.sizes = '100vw'; i.srcset = `${b.m} 1080w, ${b.l} 2048w`; i.src = b.m; return i; };
  const first = img(list[0]);
  // 첫 사진이 실제로 열린 뒤에만 기본 히어로와 교체한다
  first.onload = () => { box.append(first); box.hidden = false; $('#top').classList.add('has-banner'); requestAnimationFrame(() => first.classList.add('is-on')); };
  if (list.length < 2 || reduce) return;
  let n = 0, els = [first];
  setInterval(() => {
    if (document.hidden || !first.complete || box.hidden) return;
    const next = (n + 1) % list.length; // 다음 사진은 필요할 때 하나씩 불러온다
    if (!els[next]) { els[next] = img(list[next]); box.append(els[next]); }
    if (!els[next].complete || !els[next].naturalWidth) return;
    els[n].classList.remove('is-on'); els[next].classList.add('is-on'); n = next;
  }, 6000);
}
function applyDealer(d, home) {
  set($('#dealer'), off.has('dealer') ? '' : dealerBlock(d, home, { cta: true }));
  set($('#sellCta'), html`${menuOn(home, 'sell') ? html`<a class="btn btn--light" href="${to('sell/')}">매입 견적 요청</a>` : ''}${ctaButtons(d, home, ['전화로 판매 상담', '카카오톡으로 판매 상담'])}`);
}
async function applyContents(home) {
  const get = async (type, n) => off.has(type === 'youtube' ? 'youtube' : 'reviews') ? [] : (await api.getContents(type, n).catch(e => { console.error(e); return []; }));
  const [yt, rv] = await Promise.all([get('youtube', 4), menuOn(home, 'reviews') ? get('review', 3) : []]);
  $('#youtube').hidden = !yt.length; set($('#ytList'), html`${yt.map(video)}`);
  $('#reviews').hidden = !rv.length; set($('#rvList'), html`${rv.map(review)}`);
}
/* 관리자가 정한 영역 순서와 공개 여부 */
let off = new Set();
function applySections(home) {
  const box = $('#secs'), rows = homeSections(home);
  off = new Set(rows.filter(r => !r.on).map(r => r.id));
  document.body.classList.toggle('no-fin', off.has('finance'));
  for (const r of rows) { const el = $(`[data-sec="${r.id}"]`, box); if (!el) continue; box.append(el); if (['poster', 'battery', 'finance', 'sell', 'inventory'].includes(r.id)) el.hidden = !r.on; }
}

/* 할부 계산 */
function updateFinance() {
  const f = $('#finForm'), price = +f.price.value, down = +f.down.value, rate = +f.rate.value, term = +f.term.value;
  const { loan, pay } = monthly(price, down, rate, term);
  $('#finPay').textContent = won(pay);
  $('#oPrice').textContent = `${num(price)}만원`;
  $('#oDown').textContent = `${down}% (${num(Math.round(price * down / 100))}만원)`;
  $('#oRate').textContent = `연 ${rate.toFixed(1)}%`;
  $('#finSum').textContent = `할부 원금 ${num(Math.round(loan / 10000))}만원, 총 이자 ${num(Math.round((pay * term - loan) / 10000))}만원`;
}
$('#finForm').addEventListener('input', updateFinance);
$('#finForm').addEventListener('submit', e => e.preventDefault());

/* 배터리 게이지 */
const fill = () => { $('#meterFill').style.transform = 'scaleX(1)'; };
if ('IntersectionObserver' in window) {
  new IntersectionObserver((en, o) => { if (en.some(x => x.isIntersecting)) { fill(); o.disconnect(); } }, { threshold: .3 }).observe($('.meter'));
} else fill();

updateFinance();
(async () => {
  const safe = (p, d) => p.catch(e => { console.error(e); return d; });
  const start = boot('home');
  const [cars, featured, banners] = !configured ? [[], [], []] : await Promise.all([
    api.getListed().catch(e => { console.error(e); failed = true; return []; }), safe(api.getFeatured(), []), safe(api.getBanners(), [])]);
  const { home, dealer } = await start;
  CARS = cars; applySections(home); applyHome(home); if (home.bannerEnabled) applyBanners(banners);
  render(); renderLineup(); renderSelect(featured, home); renderArrival(); applyDealer(dealer, home); drawWishCount();
  if (configured) await applyContents(home);
  // 다른 화면에서 #inventory 로 들어온 경우, 내용이 채워진 뒤 위치를 다시 맞춘다
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
})();
