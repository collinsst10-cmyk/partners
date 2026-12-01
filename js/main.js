import { $, $$, set, html, raw, num, man, km } from './core/util.js';
import { configured } from './core/firebase.js';
import * as api from './core/public-api.js';
import { STATUS, fullName, canFeature, DEFAULT_HOME } from './core/model.js';
import { dealerBlock, sellerRows, contactLinks } from './core/detail.js';

const MODELS = ['Model 3', 'Model Y', 'Model S', 'Model X'];
const won = n => Math.round(n).toLocaleString('ko-KR');
let CARS = [], failed = false;

/* 관심 차량 */
let wish;
try { wish = new Set(JSON.parse(localStorage.getItem('wish') || '[]').filter(x => typeof x === 'string')); } catch { wish = new Set(); }
const saveWish = () => { try { localStorage.setItem('wish', JSON.stringify([...wish])); } catch {} };

const DEFAULTS = { model: 'all', budget: 0, km: 0, sort: 'new', wishOnly: false };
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
const pic = (v, sizes, eager) => { const u = api.urls(v.id, v.cover.mid); return html`<img src="${u.m}" srcset="${u.s} 480w, ${u.m} 1080w" sizes="${sizes}" alt="${fullName(v)}" ${eager ? '' : raw('loading="lazy"')} width="1080" height="810">`; };

function card(v) {
  const name = fullName(v);
  return html`<article class="card">
    <div class="card__img">${pic(v, '(min-width:1100px) 30vw, (min-width:720px) 46vw, 92vw')}
      <button class="card__wish" type="button" data-wish="${v.id}" aria-pressed="${wish.has(v.id)}" aria-label="${name} 관심 차량">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5S3.5 15.5 3.5 9.3A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.7c0 6.2-8.5 11.2-8.5 11.2z"/></svg>
      </button></div>
    <p class="card__top"><span class="st st--${v.status}">${STATUS[v.status]}</span></p>
    <h3><a class="card__link" href="${link(v)}">${name}</a></h3>
    <p class="card__meta">${[`${v.year}년`, km(v.km), v.extColor, v.ev.soh != null ? `배터리 ${v.ev.soh}%` : ''].filter(Boolean).join(', ')}</p>
    <div class="card__foot"><p class="card__price">${man(v.price)}</p>
      <button type="button" data-calc="${v.price}" aria-label="${name} 할부 계산">할부 계산</button></div>
  </article>`;
}

function render() {
  const box = $('#cards'), any = CARS.length > 0;
  for (const id of ['#invHead', '#chips', '#finder']) $(id).hidden = !any;
  if (!any) {
    $('#activeFilters').innerHTML = '';
    return set(box, failed
      ? html`<div class="empty" role="alert"><b>차량 정보를 불러오지 못했습니다</b>인터넷 연결을 확인한 뒤 다시 시도해 주세요.<br><button type="button" data-reload>다시 시도</button></div>`
      : html`<div class="empty"><b>${configured ? '현재 등록된 판매 차량이 없습니다' : '판매 준비 중입니다'}</b>차량이 준비되면 이곳에 공개합니다.</div>`);
  }
  const list = CARS.filter(c =>
    (state.model === 'all' || c.model === state.model) &&
    (!state.budget || c.price <= state.budget) &&
    (!state.km || c.km <= state.km) &&
    (!state.wishOnly || wish.has(c.id))
  ).sort((a, b) => (a.status === 'contract') - (b.status === 'contract') || SORT[state.sort](a, b));

  $('#invCount').textContent = `${list.length}대`;
  set(box, list.length ? html`${list.map(card)}` :
    html`<div class="empty"><b>${state.wishOnly ? '담아 둔 관심 차량이 없습니다' : '조건에 맞는 차가 없습니다'}</b><button type="button" data-reset>전체 매물 보기</button></div>`);
  const models = [...new Set(CARS.map(c => c.model))].sort((a, b) => MODELS.indexOf(a) - MODELS.indexOf(b));
  set($('#chips'), html`${['all', ...models].map(m => html`<button type="button" data-model="${m}" aria-pressed="${state.model === m}">${m === 'all' ? '전체' : m}</button>`)}`);
  const act = [];
  if (state.budget) act.push(['budget', `${num(state.budget)}만원 이하`]);
  if (state.km) act.push(['km', `${num(state.km)}km 이하`]);
  if (state.wishOnly) act.push(['wishOnly', '관심 차량만']);
  set($('#activeFilters'), html`${act.map(([k, x]) => html`<button type="button" data-clear="${k}" aria-label="${x} 조건 해제">${x} ✕</button>`)}`);
  $('#wishCount').textContent = [...wish].filter(id => CARS.some(c => c.id === id)).length;
  $('#wishToggle').setAttribute('aria-pressed', state.wishOnly);
  $('#sort').value = state.sort;
  const f = $('#finder');
  f.model.value = state.model; if (!f.model.value) f.model.value = 'all'; f.budget.value = state.budget; f.km.value = state.km;
}

// 다시 그린 뒤에도 키보드 포커스를 유지
function rerender(focusSel) { render(); if (focusSel) $(focusSel)?.focus({ preventScroll: true }); }
const goInventory = () => $('#inventory').scrollIntoView();

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.wish) { wish.has(d.wish) ? wish.delete(d.wish) : wish.add(d.wish); saveWish(); rerender(`[data-wish="${d.wish}"]`); }
  else if (d.model) { state.model = d.model; rerender(`#chips [data-model="${CSS.escape(d.model)}"]`); }
  else if (d.lineup) { Object.assign(state, DEFAULTS, { model: d.lineup }); render(); goInventory(); }
  else if (d.clear) { state[d.clear] = DEFAULTS[d.clear]; render(); }
  else if ('reset' in d) { Object.assign(state, DEFAULTS); rerender('#chips [data-model="all"]'); }
  else if ('reload' in d) location.reload();
  else if (d.calc) { $('#finForm').price.value = d.calc; updateFinance(); $('#finance').scrollIntoView(); }
});
$('#sort').addEventListener('change', e => { state.sort = e.target.value; render(); });
$('#wishToggle').addEventListener('click', () => {
  const on = !state.wishOnly; Object.assign(state, DEFAULTS, { wishOnly: on }); render(); if (on) goInventory();
});
$('#finder').addEventListener('submit', e => {
  e.preventDefault(); const f = e.target;
  Object.assign(state, { model: f.model.value, budget: +f.budget.value, km: +f.km.value, wishOnly: false });
  render(); goInventory();
});

/* 추천, 라인업 */
function renderSelect(featured, home) {
  const rows = home.showFeatured ? featured.map(f => ({ f, v: CARS.find(c => c.id === f.id) })).filter(x => x.v && canFeature(x.v)) : [];
  $('#select').hidden = !rows.length;
  set($('#selectList'), html`${rows.map(({ f, v }, i) => html`<a class="pick" href="${link(v)}">${pic(v, '(min-width:700px) 560px, 84vw', i === 0)}
    <h3>${f.title || fullName(v)}</h3>${f.copy ? html`<p>${f.copy}</p>` : ''}<p><b>${man(v.price)}</b>${f.title ? fullName(v) + ', ' : ''}${v.year}년, ${km(v.km)}</p></a>`)}`);
}
function renderLineup() {
  const color = { 'Model 3': 'red', 'Model Y': 'white', 'Model S': 'silver', 'Model X': 'white' };
  const rows = MODELS.map(m => [m, CARS.filter(c => c.model === m).length]).filter(x => x[1]);
  if (rows.length < 2) { $('#lineup').hidden = true; return; } // 모델이 하나뿐이면 구역을 보이지 않는다
  $('#lineup').hidden = false;
  set($('#lineupGrid'), html`${rows.map(([m, n]) => html`<button type="button" data-lineup="${m}">${raw(window.carSVG(m, color[m]))}<b>${m}</b><span>매물 ${n}대</span></button>`)}`);
}
$$('[data-car]').forEach(el => { el.innerHTML = window.carSVG(el.dataset.car, el.dataset.color); });

/* 브랜드, 배너, 딜러 */
function applyHome(h) {
  $('#heroTitle').textContent = h.heroTitle; $('#heroSub').textContent = h.heroSub; $('#heroSub').hidden = !h.heroSub;
  $$('[data-brand]').forEach(el => set(el, h.logoUrl ? html`<img src="${h.logoUrl}" alt="${h.brandName}">` : html`${h.brandName}`));
  $$('[data-brand-text]').forEach(el => { el.textContent = h.brandName; });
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
  set($('#dealer'), home.showDealer ? dealerBlock(d, home, { cta: true }) : '');
  const row = (k, v) => v ? html`<div><dt>${k}</dt><dd>${v}</dd></div>` : '';
  const c = contactLinks(d, home);
  set($('#footRows'), html`${d?.phone ? row('상담 전화', c.tel ? html`<a href="${c.tel}">${d.phone}</a>` : d.phone) : ''}${row('상담 시간', d?.hours)}${row('전시장', d?.address)}${sellerRows(d)}`);
  set($('#sellCta'), html`${c.tel ? html`<a class="btn btn--light" href="${c.tel}">전화로 판매 상담</a>` : ''}${c.kakao ? html`<a class="btn btn--line" href="${c.kakao}" target="_blank" rel="noopener">카카오톡으로 판매 상담</a>` : ''}`);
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

/* 내비게이션 */
const nav = $('#nav'), menuBtn = $('#menuBtn');
const onScroll = () => nav.classList.toggle('is-solid', scrollY > 40);
addEventListener('scroll', onScroll, { passive: true }); onScroll();
function setMenu(open) {
  nav.classList.toggle('is-open', open); menuBtn.setAttribute('aria-expanded', open);
  menuBtn.textContent = open ? '닫기' : '메뉴'; document.body.style.overflow = open ? 'hidden' : '';
}
menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
$('#navLinks').addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('is-open')) { setMenu(false); menuBtn.focus(); } });
matchMedia('(min-width:981px)').addEventListener('change', e => { if (e.matches) setMenu(false); });

updateFinance();
(async () => {
  if (!configured) { $('#beta').hidden = false; document.body.classList.add('has-beta'); return finish({ ...DEFAULT_HOME }, null, [], []); }
  const safe = (p, d) => p.catch(e => { console.error(e); return d; });
  const [cars, home, dealer, featured, banners] = await Promise.all([
    api.getListed().catch(e => { console.error(e); failed = true; return []; }),
    safe(api.getHome(), { ...DEFAULT_HOME }), safe(api.getDealer(), null), safe(api.getFeatured(), []), safe(api.getBanners(), [])]);
  CARS = cars; finish(home, dealer, featured, banners);
})();
function finish(home, dealer, featured, banners) {
  applyHome(home); if (home.bannerEnabled) applyBanners(banners);
  render(); renderLineup(); renderSelect(featured, home); applyDealer(dealer, home);
  $('[href="#lineup"]').hidden = $('#lineup').hidden;
  // 다른 화면에서 #inventory 로 들어온 경우, 내용이 채워진 뒤 위치를 다시 맞춘다
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
}
