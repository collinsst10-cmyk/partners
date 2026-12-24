import './core/page-loading.js';
// 고객용 HOME. HOME은 첫 화면(히어로)만 둔다. 매물·내 차 판매·상담 등은 각 메뉴 화면에서 본다
import { $, $$, set, html, num } from './core/util.js';
import { configured } from './core/firebase.js';
import * as api from './core/public-api.js';
import { boot, to } from './core/site.js';
import { watchRig } from './core/fit.js';
import { watchDrive } from './drive.js';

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
function renderPick() {
  const live = CARS.filter(onSale), cars = PICK ? live.filter(c => c.model === PICK) : live, from = minPrice(cars), box = $('#heroStock');
  $$('#heroModels a').forEach(a => { const on = a.dataset.hm === PICK; a.classList.toggle('is-on', on); on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); });
  $('#heroModels').classList.toggle('has-pick', !!PICK);
  // 자리는 늘 남겨 두고 보이기만 바꾼다(자료가 늦게 와도 아래 줄이 밀려 차 사진이 움찔하지 않게)
  box.classList.toggle('is-empty', !live.length && !PICK);
  if (PICK && !cars.length) set(box, html`${PICK} · 지금 매물이 없습니다`);
  else if (cars.length) set(box, html`<i aria-hidden="true"></i>${PICK ? `${PICK} ` : '지금 '}판매 중 <b>${cars.length}대</b>${from ? html` · ${num(from)}만원부터` : ''}`);
  const cta = $('.hero__cta .cta'), go = PICK && cars.length;
  // 매물이 없는 모델은 입고 알림(희망 매물 상담)으로 잇는다
  const want = PICK && !cars.length && live.length;
  cta.href = to(go ? 'cars/?model=' + encodeURIComponent(PICK) : want ? 'contact/?type=want&model=' + encodeURIComponent(PICK) : 'cars/');
  cta.querySelector('.cta__txt').textContent = go ? `${PICK} ${cars.length}대 보기` : want ? '입고 알림 받기' : CTA_TEXT;
  cta.classList.toggle('is-ready', !!(go || want));
}
// 모델을 고르면 아래 버튼이 흐린(꺼진) 상태에서 밝게 켜진다: 카드가 한 번 빛나고 → 버튼 글자가 바뀌며 켜지고 테두리에 빛이 한 번 돈다.
// 동작 줄이기 설정이면 상태만 바뀐다
const REDUCE = matchMedia('(prefers-reduced-motion:reduce)');
// 모델을 고르면 헤드라이트가 두 번 깜빡인다(차 문을 열 때처럼 차가 대답하는 느낌, v5.200)
let winks = [];
function wink() {
  winks.forEach(w => w.cancel());
  const o = { duration: 620, easing: 'ease-out' }, at = 'translate(-50%,-50%)';
  winks = [
    $('.hero__lamps').animate([{ opacity: 1 }, { opacity: .12, offset: .14 }, { opacity: 1, offset: .34 }, { opacity: .12, offset: .52 }, { opacity: 1, offset: .74 }, { opacity: 1 }], o),
    ...$$('.hero__beam').map(b => b.animate([{ opacity: 1, transform: at }, { opacity: 0, transform: at, offset: .14 }, { opacity: 1, transform: at + ' scale(1.35)', offset: .34 }, { opacity: 0, transform: at, offset: .52 }, { opacity: 1, transform: at + ' scale(1.5)', offset: .74 }, { opacity: 1, transform: at }], o)),
  ];
}
function linkPick(a) {
  const cta = $('.hero__cta .cta'), txt = cta.querySelector('.cta__txt');
  a.classList.remove('is-pop'); void a.offsetWidth; a.classList.add('is-pop');
  if (!cta.classList.contains('is-ready')) return;
  cta.classList.remove('is-nudge'); void cta.offsetWidth; cta.classList.add('is-nudge');
  if (REDUCE.matches) return;
  wink();
  // 글자는 제자리에서 어두웠다가 밝아진다(위로 올라오는 움직임 없음, 사용자 결정 v4.11)
  txt.animate([{ opacity: .2, textShadow: '0 0 0 rgba(255,255,255,0)' }, { opacity: 1, textShadow: '0 0 14px rgba(255,255,255,.75)', offset: .6 }, { opacity: 1, textShadow: '0 0 0 rgba(255,255,255,0)' }], { duration: 550, delay: 80, easing: 'ease-out', fill: 'backwards' });
}
function pickModels() {
  $('.hero__cta .cta').addEventListener('animationend', e => { if (e.animationName === 'ctaFlash') e.currentTarget.classList.remove('is-nudge'); });
  $('#heroModels').addEventListener('animationend', e => { if (e.animationName === 'hmPick') e.target.classList.remove('is-pop'); });
  $('#heroModels').addEventListener('click', e => {
    const a = e.target.closest('a[data-hm]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (PICK === a.dataset.hm && !a.classList.contains('is-none')) return; // 고른 모델을 한 번 더 누르면 매물로 간다
    e.preventDefault(); PICK = a.dataset.hm; renderPick(); linkPick(a);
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
  const { home } = await start;
  CARS = cars;
  applyHome(home); pickModels(); watchDrive();
  // 메인 이미지를 등록했으면 배너보다 먼저 쓴다
  if (!applyPhoto(home) && home.bannerEnabled) applyBanners(banners);
  renderHeroStock();
  $('#splash')?.remove();
})().catch(e => {
  console.error(e);
  $('#splash')?.fail();
});
