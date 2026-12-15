// 판매 차량: 구매할 수 있는 차를 발견하는 디지털 쇼룸
import { pushState, subscribeAlerts } from '../core/push.js';
import { $, $$, set, html, raw, num, man, km, toMs, toast } from '../core/util.js';
import { configured } from '../core/firebase.js';
import * as api from '../core/public-api.js';
import { TESLA, STATUS, HISTORY, HV, HW, AP, PURPOSES, fullName, confirmedOptions } from '../core/model.js';
import { wish, setWish, compare, drawWishCount, to, tabCurrent } from '../core/site.js';
import { wishView } from '../core/wishlist.js';
import { showCard } from '../core/showcard.js';
import { keepScroll, morphFrom } from '../core/move.js';
import { track, trackOnce, trackWish } from '../core/track.js';
import { loanTerms, guessNote } from '../core/calc.js';
// 판매 중인 차가 없는 모델 탭: 0 대신 종 모양. 누르면 '입고 알림 받기' 안내가 나온다
const bell = raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/></svg>');

/* 모델 알약(스마트폰): 고른 모델 칸이 커지며 'Model Y'처럼 이름이 펼쳐지고, 흰 알약이 그 칸으로 미끄러져 간다(모핑).
   다시 그려도 이전 크기·위치에서 출발해 새 자리로 함께 움직인다(FLIP) */
const pillAt = box => {
  if (!box) return null;
  const br = box.getBoundingClientRect(), b = box.querySelector('.models__ind') || box.querySelector('[aria-pressed=true]');
  const ws = {}; box.querySelectorAll('button').forEach(x => { ws[x.dataset.model] = x.getBoundingClientRect().width; });
  if (!b) return { ws };
  const r = b.getBoundingClientRect(); return { x: r.left - br.left, w: r.width, ws };
};
function slidePill(box, from) {
  const on = box.querySelector('[aria-pressed=true]'); if (!on) return;
  const ind = document.createElement('b'); ind.className = 'models__ind'; ind.setAttribute('aria-hidden', 'true'); box.prepend(ind); box.classList.add('has-ind');
  const btns = [...box.querySelectorAll('button')], to = { x: on.offsetLeft, w: on.offsetWidth };
  const put = (x, w) => { ind.style.width = w + 'px'; ind.style.transform = `translateX(${x}px)`; };
  const still = el => { el.style.transition = 'none'; };
  // 이전 크기로 잠시 되돌린 뒤 풀어 주면 칸 크기와 알약이 같은 속도로 새 자리로 간다
  const old = from?.ws || {}, moved = from && from.x != null && (Math.round(from.x) !== to.x || Math.round(from.w) !== to.w);
  [ind, ...btns].forEach(still);
  if (moved) { btns.forEach(x => { if (old[x.dataset.model]) x.style.flex = `0 0 ${old[x.dataset.model]}px`; }); put(from.x, from.w); } else put(to.x, to.w);
  box.getBoundingClientRect();
  [ind, ...btns].forEach(el => { el.style.transition = ''; });
  if (moved) { btns.forEach(x => { x.style.flex = ''; }); put(to.x, to.w); }
  if (!window.ResizeObserver) return;
  pillRO ||= new ResizeObserver(() => { const i = box.querySelector('.models__ind'); if (!i?.getAnimations?.().length && !box.querySelector('button')?.getAnimations?.().length) fitPill(box); });
  pillRO.disconnect(); pillRO.observe(box);
}
// 글꼴이 늦게 오거나 화면 폭이 바뀌어 칸 크기가 달라지면 애니메이션 없이 다시 맞춘다
const fitPill = box => { const on = box.querySelector('[aria-pressed=true]'), ind = box.querySelector('.models__ind'); if (!on || !ind) return; ind.style.transition = 'none'; ind.style.width = on.offsetWidth + 'px'; ind.style.transform = `translateX(${on.offsetLeft}px)`; ind.getBoundingClientRect(); ind.style.transition = ''; };
addEventListener('resize', () => { const box = document.getElementById('models'); if (box) fitPill(box); });
let pillRO;
const SORTS = { new: '최근 입고순', pick: '대표 선정순', low: '가격 낮은순', high: '가격 높은순', km: '주행거리 낮은순', year: '연식 최신순' };
const KM = [20000, 50000, 80000, 100000], PRICES = [2000, 2500, 3000, 3500, 4000, 4500, 5000, 6000, 7000, 8000, 10000, 12000];
// 한 가지만 고르는 조건과 여러 개를 고르는 조건
const ONE = ['model', 'price', 'year', 'km', 'purpose'], MANY = ['trim', 'ext', 'int', 'drive', 'status', 'opt'];
const blank = () => ({ model: '', price: '', year: '', km: '', purpose: '', trim: [], ext: [], int: [], drive: [], status: [], opt: [] });
const uniq = a => [...new Set(a.filter(Boolean))];
const t = v => toMs(v.createdAt);

export const alone = true;

// 매물 자료를 기다리지 않고 지난번 자료로 바로 그린다. 새 자료가 다르면(가격·판매 상태 등) 그 자리에서 한 번 다시 그린다
const KEYS = ['listed', 'featured', 'interest', 'cost'];
let life;
export default async function page(root, fresh) {
  life?.abort(); life = new AbortController(); const signal = life.signal;
  const restore = keepScroll(); if (!fresh) morphFrom(root);
  let cars = [], feats = [], hot = {}, cost = null, failed = false;
  if (fresh) [cars, feats, hot, cost] = fresh;
  else if (configured) {
    const live = Promise.all([api.getListed(), api.getFeatured().catch(e => { console.error(e); return []; }), api.getInterest(), api.getCost().catch(() => null)]);
    const snap = KEYS.map(api.snapshot), quick = snap[0] && await Promise.race([live.then(() => false, () => true), new Promise(r => setTimeout(r, 60, true))]); // 연결이 끊겨도 지난 자료로
    if (quick) {
      [cars, feats, hot, cost] = snap.map((x, i) => x ? JSON.parse(x) : [[], [], {}, null][i]);
      live.then(v => { if (!signal.aborted && v.some((x, i) => JSON.stringify(x) !== snap[i])) page(root, v); }, e => console.error(e));
    } else try { [cars, feats, hot, cost] = await live; } catch (e) { console.error(e); failed = true; }
  }
  set(root, html`<section class="show"><div class="show__head"><div><h1 id="ttl">매물조회</h1><p id="cnt" aria-live="polite"></p></div><div class="show__tools" id="tools" hidden><div class="views" role="group" aria-label="보기 방식"><button type="button" data-view="big" aria-label="크게 보기"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="10" rx="1.5"/><path d="M4 18h16"/></svg></button><button type="button" data-view="list" aria-label="목록으로 보기"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="6" height="5" rx="1"/><rect x="4" y="14" width="6" height="5" rx="1"/><path d="M13 7h7M13 16h7"/></svg></button></div><label class="sorts"><span class="sr">정렬</span><select id="sort">${Object.entries(SORTS).map(([k, l]) => html`<option value="${k}">${l}</option>`)}</select></label></div></div>
    <div class="pickbar" id="filter"><div class="models" id="models" role="group" aria-label="모델"></div><button class="fbtn" type="button" id="fopen" aria-haspopup="dialog"></button></div>
    <div id="purposes"></div>
    <a class="show__find" href="${to('find/')}"><b>나에게 맞는 차 찾기</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>
    <div class="act" id="act"></div>
    <div id="pick"></div>
    <div class="cars" id="cards"></div>
    <p class="show__fine" id="mofine" hidden></p>
    <aside class="want"><div><h2>원하는 차가 없나요</h2><p>모델과 예산을 알려주시면 맞는 차량이 들어올 때 연락드립니다.</p></div><span class="ctas"><a class="btn btn--light" href="${to('find/')}">나에게 맞는 차 찾기</a><a class="btn btn--line" href="${to('contact/?type=want')}">희망 매물 신청</a></span></aside></section>
    <div id="wishv" hidden></div><div class="cmpbar" id="cmpbar" hidden></div>`);
  const rate = loanTerms(cost);
  const rank = new Map(feats.map((f, i) => [f.id, i])), OPT = new Map(cars.map(c => [c.id, confirmedOptions(c)]));
  const CMP = { new: (a, b) => t(b) - t(a), pick: (a, b) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99) || t(b) - t(a), low: (a, b) => a.price - b.price, high: (a, b) => b.price - a.price, km: (a, b) => a.km - b.km, year: (a, b) => b.year - a.year || t(b) - t(a) };

  /* 주소에 담긴 조건 */
  const q = new URLSearchParams(location.search), st = { ...blank(), sort: SORTS[q.get('sort')] ? q.get('sort') : 'new', wish: q.get('wish') === '1' };
  for (const k of ONE) st[k] = (q.get(k) || '').slice(0, 40);
  for (const k of MANY) st[k] = q.getAll(k).map(x => x.slice(0, 40)).filter(Boolean).slice(0, 20);
  if (!/^\d*-\d*$/.test(st.price)) st.price = ''; if (!Object.hasOwn(PURPOSES, st.purpose)) st.purpose = '';
  for (const k of ['year', 'km']) if (!/^\d+$/.test(st[k])) st[k] = '';
  // 판매되거나 내려간 차량은 비교 목록에서 정리한다
  if (!failed && configured) { const ids = new Set(cars.map(c => c.id)); compare.list().forEach(i => ids.has(i) || compare.set(i, false)); }

  // 모델 순서는 HOME과 같이 S·3·X·Y
  const models = uniq(['Model S', 'Model 3', 'Model X', 'Model Y', ...Object.keys(TESLA), ...cars.map(c => c.model)]);
  /* 보기 방식: 크게(사진 중심) / 목록(한 화면에 여러 대). 이 기기에 기억한다 */
  const VK = 'partners-view'; let view = 'big'; try { if (localStorage.getItem(VK) === 'list') view = 'list'; } catch {}
  // 크게 보기(스마트폰): 모든 차가 같은 높이(한 화면). 처음 들어오거나 모델을 바꾸면 첫 차가 화면에 딱 맞게 선다
  const feedMode = () => view === 'big' && matchMedia('(max-width:980px)').matches;
  // scrollIntoView의 scroll-margin 처리가 브라우저마다 달라 위치를 직접 계산한다
  const toFirst = () => { const c = $('#cards .car'); if (c) { scrollTo({ top: Math.max(0, Math.round(c.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(c).scrollMarginTop) || 0))), behavior: 'instant' }); return true; } };
  /* 처음 들어올 때(홈에서 모델을 골라 온 경우 포함) 첫 차에 맞춰 선다. 화면 전환·사진 로딩 중에 iOS가 위치를 맨 위로 되돌리는 경우가 있어
     손대기 전까지 몇 번 더 맞춘다 */
  const landFirst = () => { let touched = false; const stop = () => { touched = true; }; for (const ev of ['touchstart', 'wheel', 'keydown']) addEventListener(ev, stop, { once: true, passive: true });
    const go = () => { if (!touched && scrollY < 8 && feedMode() && !st.wish && !pickOn) toFirst(); };
    go(); requestAnimationFrame(() => requestAnimationFrame(go)); addEventListener('pagereveal', go, { once: true }); addEventListener('load', go, { once: true }); [150, 400, 900].forEach(t => setTimeout(go, t)); };
  const drawView = () => { $('#cards').classList.toggle('cars--list', view === 'list'); $('#cards').classList.toggle('cars--feed', view === 'big'); document.documentElement.classList.toggle('feed', view === 'big'); for (const b of root.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', b.dataset.view === view); };
  function match(c, s) {
    const [lo, hi] = s.price.split('-'), has = (k, v) => !s[k].length || s[k].includes(v);
    return (!s.model || c.model === s.model) && (!+lo || c.price >= +lo) && (!+hi || c.price <= +hi) && (!s.year || c.year >= +s.year) && (!s.km || c.km <= +s.km)
      && (!s.purpose || c.purposes.includes(s.purpose)) && has('trim', c.trim) && has('ext', c.extColor) && has('int', c.intColor) && has('drive', c.drive) && has('status', c.status)
      && s.opt.every(o => OPT.get(c.id).includes(o)) && (!st.wish || wish.has(c.id));
  }
  const priceLabel = p => { const [lo, hi] = p.split('-').map(Number); return lo && hi ? `${num(lo)}~${num(hi)}만원` : hi ? `${num(hi)}만원 이하` : `${num(lo)}만원 이상`; };
  const label = (k, v) => k === 'price' ? priceLabel(v) : k === 'km' ? `${num(v)}km 이하` : k === 'year' ? `${v}년 이후` : k === 'status' ? STATUS[v] || v : v;
  // 화면에 따로 드러나는 조건(모델, 구매 목적)은 적용한 필터 수에서 뺀다
  const active = s => [...ONE.filter(k => !['model', 'purpose'].includes(k) && s[k]).map(k => [k, s[k]]), ...MANY.flatMap(k => s[k].map(v => [k, v]))];

  // 카드는 한 번만 만들어 다시 쓴다. 조건을 바꿔도 사진을 새로 그리지 않아 반응이 빠르다
  const nodes = new Map();
  const showBackground = card => card.style.setProperty('--bg', `url("${card.dataset.photoBackground}")`);
  const backgrounds = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !feedMode()) continue;
      showBackground(target);
      backgrounds.unobserve(target);
    }
  }, { rootMargin: '300px 0px' }) : null;
  signal.addEventListener('abort', () => backgrounds?.disconnect());
  const mobile = matchMedia('(max-width:980px)');
  const node = v => {
    if (!nodes.has(v.id)) {
      const d = document.createElement('div');
      set(d, showCard(v, { featured: rank.has(v.id), hot: hot[v.id], rate }));
      nodes.set(v.id, d.firstElementChild);
    }
    return nodes.get(v.id);
  };
  function renderCards(list) {
    const grid = $('#cards'), cards = list.map(node);
    if (grid.children.length !== cards.length || cards.some((card, i) => card !== grid.children[i])) grid.replaceChildren(...cards);
    prioritizeCards(cards);
  }
  function prioritizeCards(cards = $$('#cards .car')) {
    backgrounds?.disconnect();
    cards.forEach((card, i) => {
      const img = $('.car__img img', card), rect = img.getBoundingClientRect();
      const visible = rect.width > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
      img.fetchPriority = i === 0 && (!pickOn || !mobile.matches) ? 'high' : 'auto';
      img.loading = visible || img.fetchPriority === 'high' ? 'eager' : 'lazy';
      if (card.style.getPropertyValue('--bg')) return;
      if (feedMode() && (visible || !backgrounds)) showBackground(card);
      else backgrounds?.observe(card);
    });
  }
  mobile.addEventListener?.('change', () => prioritizeCards(), { signal });
  function marks() { for (const [id, el] of nodes) { $('[data-wish]', el).setAttribute('aria-pressed', wish.has(id)); const c = $('[data-cmp]', el), on = compare.has(id); c.setAttribute('aria-pressed', on); c.textContent = on ? '비교 담김' : '비교'; } }
  // 크게 보기(스마트폰): 아래에 차가 더 있다는 걸 알 수 있게 카드 아래 가운데에 '다음 차량'과 화살표(마지막 차는 없음)
  function nexts(list) {
    list.forEach((v, i) => { const el = nodes.get(v.id), body = $('.car__body', el); let h = $('.car__next', el); if (!h) { h = document.createElement('div'); h.className = 'car__next'; body.append(h); }
      set(h, i < list.length - 1 ? html`<button type="button" data-down aria-label="다음 차량"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>` : '');
      const b = $('[data-down]', h); if (b) b.onclick = () => el.nextElementSibling?.scrollIntoView({ behavior: 'smooth' }); });
  }
  /* 첫 화면(스마트폰 크게 보기, 전체·조건 없음): 가장 인기 많은 매물(최근 7일 조회 많은 순, 관리자 관심도 집계) 한 대 크게 + 새로 들어온 차 2대.
     조회 자료가 없으면 '추천'이라 하지 않고 최신 입고 차를 그대로 보여 준다 */
  let pickOn = false;
  function drawPick(list) {
    const ok = list.filter(c => c.status === 'available');
    pickOn = !st.wish && !st.model && !st.purpose && !active(st).length && ok.length >= 3;
    if (!pickOn) return set($('#pick'), '');
    const byNew = [...ok].sort((a, b) => t(b) - t(a)), most = (hot['#top'] || []).map(id => ok.find(c => c.id === id)).find(Boolean);
    const top = most || byNew[0], [k, h, sub] = most ? ['MOST WANTED', '가장 인기 많은 매물', '최근 7일 조회가 가장 많은 차량'] : ['NEW ARRIVAL', '지금 만나는 테슬라', '가장 최근 들어온 차량'];
    const news = byNew.filter(c => c !== top).slice(0, 2), img = (c, big) => { const u = api.urls(c.id, c.cover.mid); return html`<img src="${big ? u.m : u.s}" alt="" ${big ? raw('fetchpriority="high"') : raw('loading="lazy"')} decoding="async" width="1080" height="675">`; };
    const go = c => to('car/?id=' + c.id), nm = c => `${c.model}${c.trim ? ' ' + c.trim : ''}`;
    set($('#pick'), html`<section class="pick" aria-label="${h}"><p class="pick__k">${k}</p><h2 class="pick__h">${h}</h2>
      <article class="pick__top"><a href="${go(top)}" class="pick__img" tabindex="-1" aria-hidden="true">${img(top, 1)}</a><div class="pick__row"><a href="${go(top)}"><b>${nm(top)}</b><span>${sub} · ${man(top.price)}</span></a><button class="pick__wish" type="button" data-wish="${top.id}" aria-pressed="${wish.has(top.id)}" aria-label="${fullName(top)} 관심 차량"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-9.2-8.6C1.3 8.5 3 5 6.4 5c2 0 3.2 1.1 3.9 2.2h3.4C14.4 6.1 15.6 5 17.6 5 21 5 22.7 8.5 21.2 11.4 19 15.6 12 20 12 20z" transform="translate(0 -.5)"/></svg></button></div></article>
      ${news.length ? html`<div class="pick__more"><div class="pick__sec"><h2 class="pick__h">새롭게 만나는 테슬라</h2><button type="button" data-more>더 보기<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button></div>
      <ul class="pick__new">${news.map(c => html`<li><a href="${go(c)}"><span class="pick__img">${img(c)}</span><span class="pick__nm"><b>${c.model}</b><span>${man(c.price)}</span></span></a></li>`)}</ul></div>` : ''}</section>`);
    fitPick();
    $$('#pick .pick__new img').forEach(image => {
      const rect = image.getBoundingClientRect();
      if (rect.width > 0 && rect.bottom > 0 && rect.top < window.innerHeight) image.loading = 'eager';
    });
  }
  // 첫 화면은 하단 메뉴 위 남은 높이에 딱 맞춘다(아무것도 메뉴에 가리지 않게). 큰 사진이 남는 높이를 채운다
  const fitPick = () => { const p = $('.pick'); if (p) p.style.setProperty('--pick-top', `${Math.round(p.getBoundingClientRect().top + scrollY)}px`); };
  addEventListener('resize', () => fitPick(), { passive: true, signal });
  let T;
  function logSearch(n) {
    clearTimeout(T);
    const c = {}; for (const k of ['model', 'price', 'year', 'km']) if (st[k]) c[k] = st[k].slice(0, 20); if (st.trim.length) c.trim = st.trim.join(',').slice(0, 40);
    if (!Object.keys(c).length) return;
    T = setTimeout(() => { const k = JSON.stringify(c); trackOnce('search', k, { page: 'buy', q: c, n }); if (!n) trackOnce('empty', k, { page: 'buy', q: c }); }, 1500);
  }
  let wv = null;
  function draw(user) {
    // 관심차량은 비교·상담 중심의 전용 화면(wishlist.js)으로 그린다
    $('.show').hidden = st.wish; $('#wishv').hidden = !st.wish;
    if (st.wish) {
      document.documentElement.classList.remove('feed'); $('#cmpbar').hidden = true; document.body.classList.remove('has-cmp');
      document.title = document.title.replace(/^[^|]+/, '관심차량 '); if (user) history.replaceState(history.state, '', '?wish=1');
      (wv ||= wishView($('#wishv'), cars, { failed })).draw(); tabCurrent('wish'); return;
    }
    drawView(); wv?.reset();
    const any = cars.length > 0, list = cars.filter(c => match(c, st)).sort((a, b) => (a.status === 'contract') - (b.status === 'contract') || CMP[st.sort](a, b));
    const sale = list.filter(c => c.status === 'available').length, wait = list.length - sale;
    $('#ttl').textContent = st.wish ? '관심차량' : '매물조회'; document.title = document.title.replace(/^[^|]+/, (st.wish ? '관심차량' : '매물조회') + ' ');
    $('#cnt').textContent = failed || !any ? '' : st.wish ? `${list.length}대` : `판매 중 ${sale}대${wait ? `, 계약 진행 ${wait}대` : ''}`;
    $('#filter').hidden = $('#tools').hidden = !any;
    const base = cars.filter(c => !st.wish || wish.has(c.id)), cnt = m => base.filter(c => !m || c.model === m).length;
    const was = pillAt($('#models'));
    set($('#models'), html`${[['', '전체'], ...models.filter(m => cnt(m) || m === st.model || Object.hasOwn(TESLA, m)).map(m => [m, m])].map(([k, l]) => html`<button type="button" data-model="${k}" aria-pressed="${st.model === k}" aria-label="${l}${any ? (k && !cnt(k) ? ' 판매 중인 차 없음, 입고 알림 신청' : ` ${cnt(k)}대`) : ''}">${/^Model /.test(l) ? html`<i>Model </i>${l.slice(6)}` : l}${any ? (k && !cnt(k) ? html`<span class="models__bell">${bell}</span>` : html`<span>${cnt(k)}</span>`) : ''}</button>`)}`);
    slidePill($('#models'), was);
    const n = active(st).length;
    set($('#fopen'), html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg><span>필터</span>${n ? html`<b>${n}</b>` : ''}`);
    const ps = Object.keys(PURPOSES).map(k => [k, cars.filter(c => c.purposes.includes(k) && (!st.model || c.model === st.model)).length]).filter(x => x[1] || x[0] === st.purpose);
    set($('#purposes'), ps.length && !st.wish ? html`<div class="purp" role="group" aria-label="구매 목적">${ps.map(([k, c]) => html`<button type="button" data-purpose="${k}" aria-pressed="${st.purpose === k}">${PURPOSES[k][0]}<span>${c}</span></button>`)}</div>${st.purpose ? html`<p class="purp__d">${PURPOSES[st.purpose][1]}</p>` : ''}` : '');
    const act = st.wish ? [] : active(st); $('.show').classList.toggle('is-wish', st.wish);
    set($('#act'), html`${act.map(([k, v]) => html`<button type="button" data-clear="${k}" data-v="${v}" aria-label="${k === 'wish' ? '관심 차량만' : label(k, v)} 조건 해제">${k === 'wish' ? '관심 차량만' : label(k, v)}<i aria-hidden="true">✕</i></button>`)}`);
    $('#sort').value = st.sort;
    drawPick(failed ? [] : list); if (list.length && !failed) { renderCards(list); marks(); nexts(list); }
    else set($('#cards'), failed ? html`<div class="empty" role="alert"><b>차량 정보를 불러오지 못했습니다</b>인터넷 연결을 확인해 주세요.<br><button type="button" data-reload>다시 시도</button></div>`
      : any && st.model && !st.wish ? html`<div class="empty empty--want"><b>${cnt(st.model) ? '조건에 맞는 차가 없습니다' : `지금 판매 중인 ${st.model} 매물이 없습니다`}</b>${st.model} 입고 소식을 가장 먼저 알려 드릴게요.<span class="ctas">${pushState() === 'ok' ? html`<button type="button" class="btn btn--light" data-stockpush="${st.model}">휴대폰 알림으로 받기</button><a class="btn btn--line" href="${to(`contact/?type=want&model=${encodeURIComponent(st.model)}`)}">상담으로 신청</a>` : html`<a class="btn btn--light" href="${to(`contact/?type=want&model=${encodeURIComponent(st.model)}`)}">${st.model} 입고 알림 받기</a>`}<button type="button" data-reset>전체 차량 보기</button></span></div>`
      : html`<div class="empty"><b>${!any ? (configured ? '현재 등록된 판매 차량이 없습니다' : '판매 준비 중입니다') : st.wish ? '아직 담아 둔 차가 없습니다' : '조건에 맞는 차가 없습니다'}</b>${st.wish && any ? html`<span class="empty__p">마음에 드는 차의 ♡를 누르면 이곳에 모입니다.</span>` : ''}${any ? html`<button type="button" data-reset>${st.wish ? '매물 보러 가기' : '전체 차량 보기'}</button>` : '차량이 준비되면 이곳에 공개합니다.'}</div>`);
    const fine = $('#mofine'); fine.hidden = !list.length || failed || st.wish; fine.textContent = `월 금액은 ${guessNote(rate)} 시 원리금 균등 상환 예상액입니다. 실제 조건은 금융사 심사에 따라 다릅니다.`;
    const p = new URLSearchParams(); ONE.forEach(k => st[k] && p.set(k, st[k])); MANY.forEach(k => st[k].forEach(v => p.append(k, v))); if (st.sort !== 'new') p.set('sort', st.sort); if (st.wish) p.set('wish', 1);
    if (user) history.replaceState(history.state, '', String(p) ? '?' + p : location.pathname);
    drawCmp(); tabCurrent(st.wish ? 'wish' : 'buy'); if (!failed && any && !st.wish) logSearch(list.length);
  }
  // 조건을 바꾸면 목록의 시작이 보이게 한다. 이미 위에 있으면 움직이지 않는다
  const toTop = () => { if (feedMode() && !st.wish && !pickOn && toFirst()) return; const y = $('.show').offsetTop; if (scrollY > y) scrollTo({ top: y, behavior: 'instant' }); };

  /* 상세 필터: 아래에서 올라오는 창. 적용을 눌러야 목록이 바뀐다 */
  function openFilter() {
    const s = structuredClone(Object.fromEntries([...ONE, ...MANY].map(k => [k, st[k]]))), d = document.createElement('dialog');
    d.className = 'fs'; d.setAttribute('aria-label', '상세 필터');
    set(d, html`<div class="fs__top"><h2>상세 필터</h2><button type="button" data-x aria-label="닫기">✕</button></div><div class="fs__body" tabindex="-1"></div><div class="fs__foot"><button class="btn btn--line" type="button" data-init>초기화</button><button class="btn btn--light" type="button" data-go></button></div>`);
    const body = $('.fs__body', d), chips = (k, list, many) => html`<div class="fchips">${list.map(([v, l]) => html`<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${many ? s[k].includes(v) : s[k] === v}">${l}</button>`)}</div>`;
    const group = (title, inner) => html`<section><h3>${title}</h3>${inner}</section>`, sel = (k, lab, list, v) => html`<label><span class="sr">${lab}</span><select data-s="${k}">${list.map(([x, l]) => html`<option value="${x}" ${String(x) === String(v) ? raw('selected') : ''}>${l}</option>`)}</select></label>`;
    function paint() {
      const y = body.scrollTop, inModel = cars.filter(c => !s.model || c.model === s.model), vals = f => uniq(inModel.map(f)).sort().map(x => [x, x]);
      const trims = vals(c => c.trim), ext = vals(c => c.extColor), int = vals(c => c.intColor), drv = vals(c => c.drive), sts = uniq(cars.map(c => c.status)).map(x => [x, STATUS[x]]), op = uniq([...s.opt, ...inModel.flatMap(c => OPT.get(c.id))]).slice(0, 24).map(x => [x, x]);
      s.trim = s.trim.filter(x => trims.some(y => y[0] === x));
      const [lo, hi] = s.price ? s.price.split('-') : ['', ''], pl = v => uniq([...PRICES, +v]).sort((a, b) => a - b), years = uniq(cars.map(c => c.year)).sort((a, b) => b - a), pp = Object.entries(PURPOSES).filter(([k]) => cars.some(c => c.purposes.includes(k))).map(([k, [n]]) => [k, n]);
      set(body, html`${group('차량 모델', chips('model', [['', '전체'], ...models.map(m => [m, m])]))}
        ${trims.length ? group('세부 등급', chips('trim', trims, 1)) : ''}
        ${group('판매 가격', html`<div class="frow">${sel('lo', '최저 가격', [['', '최저'], ...pl(lo).map(n => [n, `${num(n)}만원`])], lo)}<i aria-hidden="true">~</i>${sel('hi', '최고 가격', [['', '최고'], ...pl(hi).map(n => [n, `${num(n)}만원`])], hi)}</div>`)}
        ${group('연식', chips('year', [['', '전체'], ...years.map(y => [String(y), `${y}년 이후`])]))}
        ${group('주행거리', chips('km', [['', '전체'], ...uniq([...KM, +s.km]).sort((a, b) => a - b).map(n => [String(n), `${num(n)}km 이하`])]))}
        ${pp.length ? group('구매 목적', chips('purpose', [['', '전체'], ...pp])) : ''}
        ${ext.length ? group('외장 색상', chips('ext', ext, 1)) : ''}${int.length ? group('내장 색상', chips('int', int, 1)) : ''}${drv.length ? group('구동 방식', chips('drive', drv, 1)) : ''}
        ${op.length ? group('확인된 주요 옵션', chips('opt', op, 1)) : ''}${sts.length > 1 ? group('판매 상태', chips('status', sts, 1)) : ''}`);
      body.scrollTop = y;
      const n = cars.filter(c => match(c, s)).length, b = $('[data-go]', d); b.textContent = n ? `차량 ${n}대 보기` : '조건에 맞는 차가 없습니다'; b.disabled = !n;
    }
    const close = () => { if (d.classList.contains('is-out')) return; d.classList.add('is-out'); setTimeout(() => d.close(), matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 180); };
    d.addEventListener('change', e => { const k = e.target.dataset.s; if (!k) return; let [lo, hi] = s.price ? s.price.split('-') : ['', '']; if (k === 'lo') lo = e.target.value; else hi = e.target.value; if (+lo && +hi && +lo > +hi) [lo, hi] = [hi, lo]; s.price = lo || hi ? `${lo}-${hi}` : ''; paint(); $(`[data-s=${k}]`, d).focus({ preventScroll: true }); });
    d.onclick = e => {
      const b = e.target.closest('button');
      if (e.target === d || (b && 'x' in b.dataset)) return close();
      if (!b) return;
      const { k, v } = b.dataset;
      if (k) { if (MANY.includes(k)) s[k] = s[k].includes(v) ? s[k].filter(x => x !== v) : [...s[k], v]; else s[k] = v; if (k === 'model') s.trim = []; paint(); $(`.fchips [data-k="${k}"][data-v="${CSS.escape(v)}"]`, d)?.focus({ preventScroll: true }); }
      else if ('init' in b.dataset) { Object.assign(s, blank()); paint(); }
      else if ('go' in b.dataset) { Object.assign(st, s); close(); draw(1); toTop(); }
    };
    d.oncancel = e => { e.preventDefault(); close(); }; d.onclose = () => { document.documentElement.style.overflow = ''; d.remove(); $('#fopen').focus({ preventScroll: true }); };
    document.body.append(d);
    // 누른 표시를 먼저 보여준 다음 창을 연다
    requestAnimationFrame(() => setTimeout(() => { if (d.isConnected) d.showModal(); document.documentElement.style.overflow = 'hidden'; paint(); body.focus({ preventScroll: true }); }));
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

  $('#sort').onchange = e => { st.sort = e.target.value; draw(1); };
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (b.id === 'fopen') openFilter();
    else if (d.view) { view = d.view; try { localStorage.setItem(VK, view); } catch {} drawView(); prioritizeCards(); }
    else if ('model' in d) { const x = $('#models').scrollLeft; st.model = d.model; st.trim = []; draw(1); $('#models').scrollLeft = x; $(`#models [data-model="${CSS.escape(d.model)}"]`)?.focus({ preventScroll: true }); toTop(); }
    else if (d.purpose) { const x = $('.purp').scrollLeft; st.purpose = st.purpose === d.purpose ? '' : d.purpose; draw(1); if ($('.purp')) $('.purp').scrollLeft = x; $(`[data-purpose="${d.purpose}"]`)?.focus({ preventScroll: true }); }
    else if (d.clear) { if (d.clear === 'wish') st.wish = false; else if (MANY.includes(d.clear)) st[d.clear] = st[d.clear].filter(x => x !== d.v); else st[d.clear] = ''; draw(1); }
    else if ('reset' in d) { Object.assign(st, blank(), { wish: false }); draw(1); }
    // 판매 중인 차가 없는 모델: 이름·연락처 없이 휴대폰 알림(무료 푸시)으로 입고 소식 받기
    else if (d.stockpush) { b.disabled = true; subscribeAlerts([{ kind: 'stock', model: d.stockpush }]).then(() => { toast(`${d.stockpush} 입고 시 휴대폰 알림으로 알려 드릴게요`); b.textContent = '알림 신청 완료'; track('cta', { page: 'buy', v: 'stock_push' }); }, err => { console.error(err); b.disabled = false; toast(err.message?.includes('허용') ? err.message : '휴대폰 알림을 켜지 못했어요. 상담으로 신청해 주세요'); }); }
    else if ('reload' in d) location.reload();
    // 관심과 비교는 목록을 다시 그리지 않고 누른 버튼만 바꾼다
    else if (d.wish) { const on = !wish.has(d.wish); setWish(d.wish, on, cars.find(c => c.id === d.wish)); trackWish(d.wish, on, 'buy'); drawWishCount(); if (st.wish) draw(); else root.querySelectorAll(`[data-wish="${CSS.escape(d.wish)}"]`).forEach(x => x.setAttribute('aria-pressed', on)); }
    else if (d.cmp) { const on = !compare.has(d.cmp); if (on && compare.size() >= 3) return toast('비교는 3대까지 할 수 있습니다'); compare.set(d.cmp, on); marks(); drawCmp(); }
    else if ('more' in d) toFirst();
    else if ('cmpclear' in d) { compare.list().forEach(i => compare.set(i, false)); marks(); drawCmp(); }
    else if ('cmpopen' in d) location.href = to('compare/?ids=' + compare.list().slice(0, 3).join(','));
  }, { signal });
  // 상세에서 관심을 바꾸고 돌아온 경우
  addEventListener('pageshow', e => { if (e.persisted) { wish.reload(); drawWishCount(); draw(); } }, { signal });
  // 이 화면 안에서 매물조회와 관심차량을 오갈 때는 화면을 새로 열지 않고 바로 바꾼다
  $('.tabbar')?.addEventListener('click', e => {
    const a = e.target.closest('.tabbar__buy,.tabbar__wish'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); const w = a.classList.contains('tabbar__wish');
    // 같은 화면 안에서 매물조회 ↔ 관심차량을 바꿀 때도 다른 메뉴처럼 은은하게 전환
    const swap = () => { if (w !== st.wish) { Object.assign(st, blank(), { wish: w, sort: st.sort }); draw(1); } tabCurrent(w ? 'wish' : 'buy'); scrollTo({ top: 0, behavior: 'instant' }); };
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(swap).ready.catch(() => {}); else swap();
  }, { signal });
  drawView(); draw(); restore(); if (!scrollY) landFirst();
}
