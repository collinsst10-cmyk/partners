import { $, $$, set, html, raw, num, man, km, safeUrl } from './core/util.js';
import { configured } from './core/firebase.js';
import * as api from './core/public-api.js';
import { fullName, canFeature, isArrival, homeSections, menuOn } from './core/model.js';
import { contactLinks } from './core/detail.js';
import { boot, wish, drawWishCount, ctaButtons, to } from './core/site.js';
import { card, pic } from './core/card.js';
import { video, review, paras } from './core/blocks.js';
import { track, trackWish } from './core/track.js';
import { startScenes } from './core/scenes.js';
import { watchRig } from './core/fit.js';

// HOME은 S·3·X·Y 순서(테슬라 판매 모델 4종)
const MODELS = ['Model S', 'Model 3', 'Model X', 'Model Y'], HOME_MAX = 6;
const won = n => Math.round(n).toLocaleString('ko-KR');
let CARS = [], failed = false;
const DEFAULTS = { model: 'all', sort: 'pick' };
let PICKS = new Map(); // 추천 차량 id → 순서와 추천 제목
const state = { ...DEFAULTS };

/* 할부 공식: 원리금 균등 */
function monthly(priceMan, downPct, rate, term) {
  const loan = priceMan * 10000 * (1 - downPct / 100), r = rate / 1200;
  return { loan, pay: loan * r / (1 - Math.pow(1 + r, -term)) };
}

/* 매물 */
const t = v => v.createdAt?.toMillis?.() || 0;
const SORT = {
  pick: (a, b) => (PICKS.get(a.id)?.i ?? 99) - (PICKS.get(b.id)?.i ?? 99) || t(b) - t(a),
  new: (a, b) => t(b) - t(a),
  low: (a, b) => a.price - b.price,
  km: (a, b) => a.km - b.km,
  soh: (a, b) => (b.ev.soh ?? -1) - (a.ev.soh ?? -1), // 미확인은 뒤로
};
const link = v => `car/?id=${v.id}`;
const onSale = v => v.status === 'available';
// 가격 미정은 빼고 가장 낮은 가격. 없으면 0
const minPrice = list => { const ps = list.map(v => v.price).filter(p => p > 0); return ps.length ? Math.min(...ps) : 0; };

/* 히어로: 지금 실제로 판매 중인 대수와 모델별 시작 가격. 판매 가능 차량이 없으면 보이지 않는다 */
function renderHeroStock() {
  const live = CARS.filter(onSale), from = minPrice(live), box = $('#heroStock');
  box.hidden = !live.length;
  if (live.length) set(box, html`<i aria-hidden="true"></i>지금 판매 중 <b>${live.length}대</b>${from ? html` · ${num(from)}만원부터` : ''}`);
  $$('#heroModels a').forEach(a => {
    const cars = live.filter(c => c.model === a.dataset.hm), p = minPrice(cars);
    // 매물이 없는 모델도 자리는 두고 흐리게 보인다
    const s = a.querySelector('small') || a.appendChild(document.createElement('small'));
    s.lang = 'ko'; s.textContent = !live.length ? '' : !cars.length ? '매물 없음' : p ? `${num(p)}만~` : `${cars.length}대`;
    a.classList.toggle('is-none', !!live.length && !cars.length);
    if (cars.length) a.setAttribute('aria-label', `${a.dataset.hm} ${cars.length}대${p ? `, ${num(p)}만원부터` : ''}`); else a.removeAttribute('aria-label');
  });
  $('#heroModels').classList.toggle('has-price', live.length > 0);
}

function render() {
  const box = $('#cards'), any = CARS.length > 0;
  for (const id of ['#sortBox', '#chips', '#find .finder']) $(id).hidden = !any;
  if (!any) {
    $('#allCars').hidden = true; $('#invCount').textContent = '';
    return set(box, failed
      ? html`<div class="empty" role="alert"><b>차량 정보를 불러오지 못했습니다</b>인터넷 연결을 확인한 뒤 다시 시도해 주세요.<br><button type="button" data-reload>다시 시도</button></div>`
      : html`<div class="empty"><b>${configured ? '현재 등록된 판매 차량이 없습니다' : '판매 준비 중입니다'}</b>차량이 준비되면 이곳에 공개합니다.</div>`);
  }
  const list = CARS.filter(c => state.model === 'all' || c.model === state.model)
    .sort((a, b) => (a.status === 'contract') - (b.status === 'contract') || SORT[state.sort](a, b));

  const from = minPrice(list.filter(onSale));
  $('#invCount').textContent = `${list.length}대${from ? ` · ${num(from)}만원부터` : ''}`;
  // 마지막 칸: 찾는 차가 없으면 희망 차량 등록으로 이어 준다(판매 기회를 놓치지 않도록)
  const want = html`<a class="wantcard${list.length < 3 ? ' wantcard--wide' : ''}" href="${to('contact/?type=want')}"><b>찾는 테슬라가 없나요?</b><span>모델·예산·옵션을 남겨 주시면<br>맞는 차가 들어올 때 먼저 연락드립니다.</span><em>희망 차량 등록</em></a>`;
  set(box, html`${list.slice(0, HOME_MAX).map(v => card(v, { note: PICKS.get(v.id)?.title }))}${want}`);
  $('#allCars').hidden = false;
  $('#allCars a').textContent = list.length > HOME_MAX ? `${state.model === 'all' ? '전체 차량' : state.model} ${list.length}대 보기` : '판매 중인 차량 모두 보기';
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
  if (d.wish) { const on = !wish.has(d.wish); wish.set(d.wish, on); trackWish(d.wish, on, 'home'); drawWishCount(); rerender(`[data-wish="${d.wish}"]`); }
  else if (d.model) { if (d.model !== 'all') track('model', { page: 'home', q: { model: d.model } }); state.model = d.model; rerender(`#chips [data-model="${CSS.escape(d.model)}"]`); }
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

/* 첫 화면 */
function applyHome(h) {
  for (const [id, v] of [['#heroEn', h.heroEn], ['#heroTitle', h.heroTitle], ['#heroSub', h.heroSub]]) { $(id).textContent = v; $(id).hidden = !v; }
  document.title = `${h.brandName} | 테슬라 중고차 전문`;
  const ms = MODELS.filter(m => (h.heroModels || MODELS).includes(m));
  set($('#heroModels'), html`${ms.map(m => html`<a href="${to('cars/?model=' + encodeURIComponent(m))}" data-hm="${m}"><b class="hm__g" aria-hidden="true">${m.slice(6)}</b><span class="hm__n">${m.toUpperCase()}</span><small></small></a>`)}`); $('#heroModels').hidden = !ms.length;
  if (h.heroIntro === false) document.documentElement.classList.remove('intro');
  try { const k = 'partners-intro'; if (h.heroIntro === false) localStorage.setItem(k, 'off'); else if (localStorage.getItem(k) === 'off') localStorage.removeItem(k); } catch {}
}
// 관리자가 등록한 메인 이미지. 스마트폰과 PC를 따로 쓰며, 실제로 열린 뒤에만 기본 차량과 교체한다
function applyPhoto(h) {
  const m = h.heroM || h.heroPc, pc = h.heroPc || h.heroM; if (!m) return false;
  const box = $('#heroPhoto'), img = new Image(), s = document.createElement('source');
  s.media = '(min-width:981px)'; s.srcset = pc; img.alt = '';
  img.onload = () => { box.hidden = false; $('#top').classList.add('has-photo'); requestAnimationFrame(() => img.classList.add('is-on')); };
  box.append(s, img); img.src = m; return true;
}
/* 상담: 연락 수단이 하나면 바로 연결하고, 여럿이면 고르게 한다 */
function applyConsult(d, h) {
  const c = contactLinks(d, h), b = $('#consultBtn'), form = h.formsOpen === true, dlg = $('#consult');
  const rows = [c.kakao && html`<a class="btn btn--light" href="${c.kakao}" target="_blank" rel="noopener">카카오톡으로 상담</a>`, c.tel && html`<a class="btn btn--light" href="${c.tel}">전화 걸기 ${c.phone}</a>`,
    form && html`<a class="btn btn--light" href="${to('contact/?type=visit')}">방문 예약</a>`, form && html`<a class="btn btn--light" href="${to('contact/')}">상담 신청 남기기</a>`].filter(Boolean);
  if (!rows.length || !dlg.showModal) return;
  if (rows.length === 1) { b.href = c.kakao || c.tel || to('contact/'); if (c.kakao) { b.target = '_blank'; b.rel = 'noopener'; } return; }
  set(dlg, html`<div class="consult__in"><div class="who">${d?.photoUrl ? html`<img src="${d.photoUrl}" alt="" loading="lazy">` : ''}<div><h2 id="consultT">${d?.name ? `${d.name} ${d.title || ''}` : '상담'}</h2><p>${d?.hours ? `상담 시간 ${d.hours}` : '편한 방법을 골라 주세요'}</p></div></div>${rows}<button class="btn" type="button" data-x>닫기</button></div>`);
  b.setAttribute('role', 'button'); b.setAttribute('aria-haspopup', 'dialog');
  b.onclick = e => { e.preventDefault(); dlg.showModal(); };
  dlg.onclick = e => { if (e.target === dlg || e.target.closest('[data-x]')) dlg.close(); };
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
/* 대표: 실제 등록한 사진, 소개, 판매 철학만 보여준다 */
function applyDealer(d, home) {
  const c = contactLinks(d, home), pts = String(home.whyPoints || '').split('\n').map(s => s.trim()).filter(Boolean), sns = [['유튜브', d?.youtube], ['인스타그램', d?.instagram], ['SNS', d?.otherSns]].filter(x => safeUrl(x[1]));
  $('#dealer').hidden = off.has('dealer') || !(d?.name || pts.length);
  set($('#dealer'), html`<div class="why__in ${d?.photoUrl ? '' : 'why__in--text'}">${d?.photoUrl ? html`<img class="why__photo" src="${d.photoUrl}" alt="${d.name}" loading="lazy" width="640" height="800">` : ''}<div>
    <p class="eyebrow" lang="en">WHY ${home.brandName}</p><h2 id="whyTitle">차량만큼 중요한 것은<br>판매하는 사람입니다.</h2>
    ${d?.name ? html`<p class="why__name">${d.name}${d.title ? html` <small>${d.title}</small>` : ''}${d.specialty ? html` <small>${d.specialty}</small>` : ''}</p>` : ''}${d?.intro ? html`<div class="why__text">${paras(d.intro)}</div>` : ''}
    <div id="whyPhil"></div>${pts.length ? html`<ul class="why__list" aria-label="판매 원칙">${pts.map(p => html`<li>${p}</li>`)}</ul>` : ''}
    ${sns.length ? html`<p class="dealer__sns">${sns.map(([n, u]) => html`<a href="${safeUrl(u)}" target="_blank" rel="noopener">${n}</a>`)}</p>` : ''}
    ${c.tel || c.kakao ? html`<p class="dealer__cta">${ctaButtons(d, home)}</p>` : ''}</div></div>`);
  set($('#sellCta'), html`${menuOn(home, 'sell') ? html`<a class="btn btn--light" href="${to('sell/')}">매입 견적 요청</a>` : ''}${ctaButtons(d, home, ['전화로 판매 상담', '카카오톡으로 판매 상담'])}`);
}
/* 영상에 나온 차량. 이미 팔렸으면 같은 모델 중 가격이 가까운 차를 안내한다 */
async function videoCar(c) {
  if (!c.vehicleId && !c.vehicleModel) return '';
  let v = CARS.find(x => x.id === c.vehicleId), sold = false;
  if (!v) {
    sold = true; let price = null;
    if (c.vehicleId) try { price = (await api.getVehicle(c.vehicleId))?.vehicle.price ?? null; } catch (e) { console.error(e); }
    v = CARS.filter(x => x.status === 'available' && x.model === c.vehicleModel).sort((a, b) => price == null ? t(b) - t(a) : Math.abs(a.price - price) - Math.abs(b.price - price))[0];
  }
  if (!v) return failed ? '' : html`<a class="vidcar vidcar--none" href="${to('contact/?type=want')}"><span><b>영상 속 차량은 판매되었습니다</b>희망 차량으로 등록하기</span></a>`;
  return html`<a class="vidcar" href="${link(v)}" data-ev="vcar" data-v="${v.id}"><img src="${api.urls(v.id, v.cover.mid).s}" alt="" loading="lazy"><span>${sold ? '영상 속 차량은 판매 완료, 비슷한 차' : '영상 속 차량'}<b>${fullName(v)}</b>${v.year}년, ${man(v.price)}</span></a>`;
}
async function applyContents(home) {
  const get = async (type, n, hide) => hide ? [] : (await api.getContents(type, n).catch(e => { console.error(e); return []; }));
  const [yt, rv, st] = await Promise.all([get('youtube', 4, off.has('youtube')), get('review', 3, off.has('reviews') || !menuOn(home, 'reviews')), get('story', 100, off.has('dealer') || !menuOn(home, 'story'))]);
  const cars = await Promise.all(yt.map(videoCar));
  $('#youtube').hidden = !yt.length; set($('#ytList'), html`${yt.map((y, i) => html`<div>${video(y)}${cars[i]}</div>`)}`);
  $('#reviews').hidden = !rv.length; set($('#rvList'), html`${rv.map(review)}`);
  const ph = st.filter(s => s.category === '판매 철학').slice(0, 1);
  if ($('#whyPhil')) set($('#whyPhil'), html`${ph.map(s => html`<div class="why__phil"><h3>${s.title}</h3><div class="why__text">${paras(s.body)}</div></div>`)}`);
}
/* 관리자가 정한 영역 순서와 공개 여부 */
let off = new Set();
function applySections(home) {
  const box = $('#secs'), rows = homeSections(home);
  off = new Set(rows.filter(r => !r.on).map(r => r.id));
  document.body.classList.toggle('no-fin', off.has('finance'));
  for (const r of rows) { const el = $(`[data-sec="${r.id}"]`, box); if (!el) continue; box.append(el); if (['poster', 'battery', 'finance', 'sell', 'inventory', 'find'].includes(r.id)) el.hidden = !r.on; }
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

// 차량 상세의 '할부 계산'에서 넘어온 가격
const calc = +new URLSearchParams(location.search).get('calc'); if (calc > 0) $('#finForm').price.value = calc;
updateFinance(); watchRig();
(async () => {
  const safe = (p, d) => p.catch(e => { console.error(e); return d; });
  const start = boot('home');
  const [cars, featured, banners] = !configured ? [[], [], []] : await Promise.all([
    api.getListed().catch(e => { console.error(e); failed = true; return []; }), safe(api.getFeatured(), []), safe(api.getBanners(), [])]);
  const { home, dealer } = await start;
  CARS = cars; PICKS = new Map(featured.map((f, i) => [f.id, { i, title: f.title }]));
  applySections(home); applyHome(home); applyConsult(dealer, home);
  // 메인 이미지를 등록했으면 배너보다 먼저 쓴다
  if (!applyPhoto(home) && home.bannerEnabled) applyBanners(banners);
  render(); renderHeroStock(); renderLineup(); renderSelect(featured, home); renderArrival(); applyDealer(dealer, home); drawWishCount();
  if (configured) await applyContents(home);
  // 점등 연출이 끝난 뒤 장면 전환을 시작한다
  const wait = document.documentElement.classList.contains('intro') ? 1300 - performance.now() : 0;
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  startScenes();
  // 다른 화면에서 #inventory 로 들어온 경우, 내용이 채워진 뒤 위치를 다시 맞춘다
  // 브라우저가 먼저 시작한 부드러운 이동이 중간에 끊길 수 있어 한 번 더 맞춘다
  const jump = () => document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({ behavior: 'instant' });
  if (location.hash.length > 1) { jump(); setTimeout(jump, 350); }
})();
