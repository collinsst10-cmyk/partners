// 고객용 HOME. HOME은 첫 화면(히어로)만 둔다. 매물·내 차 판매·상담 등은 각 메뉴 화면에서 본다
import { $, $$, set, html, num } from './core/util.js';
import { configured } from './core/firebase.js';
import * as api from './core/public-api.js';
import { contactLinks } from './core/detail.js';
import { boot, to } from './core/site.js';
import { watchRig } from './core/fit.js';

// HOME은 S·3·X·Y 순서(테슬라 판매 모델 4종)
const MODELS = ['Model S', 'Model 3', 'Model X', 'Model Y'];
let CARS = [];

const onSale = v => v.status === 'available';
// 가격 미정은 빼고 가장 낮은 가격. 없으면 0
const minPrice = list => { const ps = list.map(v => v.price).filter(p => p > 0); return ps.length ? Math.min(...ps) : 0; };

/* 히어로: 지금 실제로 판매 중인 대수와 모델별 시작 가격. 판매 가능 차량이 없으면 보이지 않는다 */
let PICK = '';
const CTA_TEXT = '판매 중인 차량 보기';
function renderHeroStock() {
  const live = CARS.filter(onSale);
  $$('#heroModels a').forEach(a => {
    const cars = live.filter(c => c.model === a.dataset.hm);
    // 매물이 없는 모델도 자리는 두고 흐리게 보인다
    const s = a.querySelector('small') || a.appendChild(document.createElement('small'));
    s.lang = 'ko'; s.textContent = !live.length ? '' : !cars.length ? '매물 없음' : `${cars.length}대`;
    a.classList.toggle('is-none', !!live.length && !cars.length);
    if (cars.length) a.setAttribute('aria-label', `${a.dataset.hm} ${cars.length}대`); else a.removeAttribute('aria-label');
  });
  $('#heroModels').classList.toggle('has-price', live.length > 0);
  renderPick();
}
/* 모델을 누르면 바로 넘어가지 않고 그 모델을 고른다. 판매 대수·시작 가격과 아래 버튼이 그 모델로 바뀌고, 한 번 더 누르거나 버튼을 누르면 매물로 간다 */
// 고른 모델 칸의 흰 테두리가 칸 사이를 미끄러지듯 옮겨 간다(모핑). 처음 나타날 때는 제자리에서 서서히
const placeFrame = (f, on) => { f.style.width = on.offsetWidth + 'px'; f.style.height = on.offsetHeight + 'px'; f.style.transform = `translate(${on.offsetLeft}px,${on.offsetTop}px)`; };
function slideFrame() {
  const box = $('#heroModels'), on = box.querySelector('a.is-on');
  let f = box.querySelector('.hm__frame');
  if (!on) { if (f) f.classList.toggle('is-show', false); return; }
  const first = !f;
  if (first) { f = document.createElement('i'); f.className = 'hm__frame'; f.setAttribute('aria-hidden', 'true'); box.append(f); }
  if (first || !f.classList.contains('is-show')) { f.style.transition = 'none'; placeFrame(f, on); f.getBoundingClientRect(); f.style.transition = ''; f.classList.add('is-show'); } else placeFrame(f, on);
}
addEventListener('resize', () => { const box = $('#heroModels'), on = box?.querySelector('a.is-on'), f = box?.querySelector('.hm__frame'); if (on && f) { f.style.transition = 'none'; placeFrame(f, on); } });
function renderPick() {
  const live = CARS.filter(onSale), cars = PICK ? live.filter(c => c.model === PICK) : live, from = minPrice(cars), box = $('#heroStock');
  $$('#heroModels a').forEach(a => { const on = a.dataset.hm === PICK; a.classList.toggle('is-on', on); on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); });
  $('#heroModels').classList.toggle('has-pick', !!PICK);
  slideFrame();
  // 자리는 늘 남겨 두고 보이기만 바꾼다(자료가 늦게 와도 아래 줄이 밀려 차 사진이 움찔하지 않게)
  box.classList.toggle('is-empty', !live.length && !PICK);
  if (PICK && !cars.length) set(box, html`${PICK} · 지금 매물이 없습니다`);
  else if (cars.length) set(box, html`<i aria-hidden="true"></i>${PICK ? `${PICK} ` : '지금 '}판매 중 <b>${cars.length}대</b>${from ? html` · ${num(from)}만원부터` : ''}`);
  const cta = $('.hero__cta .cta'), go = PICK && cars.length;
  // 매물이 없는 모델은 입고 알림(희망 매물 상담)으로 잇는다
  const want = PICK && !cars.length && live.length;
  cta.href = to(go ? 'cars/?model=' + encodeURIComponent(PICK) : want ? 'contact/?type=want&model=' + encodeURIComponent(PICK) : 'cars/');
  cta.firstChild.textContent = go ? `${PICK} ${cars.length}대 보기` : want ? '입고 알림 받기' : CTA_TEXT;
}
function pickModels() {
  $('#heroModels').addEventListener('click', e => {
    const a = e.target.closest('a[data-hm]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (PICK === a.dataset.hm && !a.classList.contains('is-none')) return; // 고른 모델을 한 번 더 누르면 매물로 간다
    e.preventDefault(); PICK = a.dataset.hm; renderPick();
  });
}

/* 첫 화면 */
// 예전 기본 부제목은 쓰지 않는다(사용자 요청). 관리자에 그대로 저장돼 있어도 보이지 않게 한다
const OLD_SUB = /^테슬라 중고차만 다룹니다\.?$/;
function heroText(h) {
  h = { ...h, heroSub: OLD_SUB.test((h.heroSub || '').trim()) ? '' : h.heroSub };
  for (const [id, v] of [['#heroEn', h.heroEn], ['#heroTitle', h.heroTitle], ['#heroSub', h.heroSub]]) { $(id).textContent = v || ''; $(id).hidden = !v; }
  document.documentElement.classList.add('hero-ready');
}
// 관리자가 바꾼 문구가 늦게 와서 기본 문구가 보였다 바뀌는(튀는) 일이 없게, 지난번 문구를 먼저 쓰고 새 값이 오면 맞춘다
const HK = 'partners-hero';
try { const c = JSON.parse(localStorage.getItem(HK) || 'null'); if (c) heroText(c); } catch {}
function applyHome(h) {
  heroText(h);
  try { localStorage.setItem(HK, JSON.stringify({ heroEn: h.heroEn, heroTitle: h.heroTitle, heroSub: h.heroSub })); } catch {}
  document.title = `${h.brandName} | 테슬라 중고차 전문`;
  const ms = MODELS.filter(m => (h.heroModels || MODELS).includes(m));
  // 기본 모델 4개와 같으면 다시 그리지 않는다(사진이 다시 그려지며 깜빡이지 않게)
  if (ms.join() !== MODELS.join() || !$('#heroModels a')) set($('#heroModels'), html`${ms.map(m => html`<a href="${to('cars/?model=' + encodeURIComponent(m))}" data-hm="${m}"><span class="hm__img"><img src="assets/lineup/model-${m.slice(6).toLowerCase()}.webp?v=2" alt="" width="480" height="360" decoding="async"></span><b class="hm__g" aria-hidden="true">${m.slice(6)}</b><span class="hm__n">${m.toUpperCase()}</span><small></small></a>`)}`); $('#heroModels').hidden = !ms.length;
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
watchRig();
(async () => {
  const safe = (p, d) => p.catch(e => { console.error(e); return d; });
  const start = boot('home');
  // 로딩 화면이 떠 있는 동안 매물조회에서 쓸 나머지 자료도 함께 받아 둔다(바로 눌러도 기다리지 않게)
  if (configured) for (const f of [api.getFeatured, api.getInterest, api.getCost]) f().catch(() => {});
  const [cars, banners] = !configured ? [[], []] : await Promise.all([safe(api.getListed(), []), safe(api.getBanners(), [])]);
  const { home, dealer } = await start;
  CARS = cars;
  applyHome(home); pickModels(); applyConsult(dealer, home);
  // 메인 이미지를 등록했으면 배너보다 먼저 쓴다
  if (!applyPhoto(home) && home.bannerEnabled) applyBanners(banners);
  renderHeroStock();
  hideSplash();
})();
/* 로딩 화면: 버전과 진행 막대를 약 3초 보여 준 뒤 걷어 낸다(세션당 한 번) */
function hideSplash() {
  const s = $('#splash'); if (!s || document.documentElement.classList.contains('nosplash')) return s?.remove();
  setTimeout(() => { s.classList.add('is-out'); setTimeout(() => s.remove(), 500); }, Math.max(0, 3000 - performance.now()));
}
