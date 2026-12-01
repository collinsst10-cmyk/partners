const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const won = n => n.toLocaleString('ko-KR');
const MODELS = ['Model 3', 'Model Y', 'Model S', 'Model X'];

/* 관심 차량 */
let wish;
try { wish = new Set(JSON.parse(localStorage.getItem('wish') || '[]')); } catch { wish = new Set(); }
const saveWish = () => { try { localStorage.setItem('wish', JSON.stringify([...wish])); } catch {} };

const DEFAULTS = { model: 'all', budget: 0, km: 0, sort: 'new', wishOnly: false };
const state = { ...DEFAULTS };

/* 할부 공식: 원리금 균등 */
function monthly(priceMan, downPct, rate, term) {
  const loan = priceMan * 10000 * (1 - downPct / 100), r = rate / 1200;
  return { loan, pay: loan * r / (1 - Math.pow(1 + r, -term)) };
}

/* 매물 */
const SORT = {
  new: (a, b) => b.added.localeCompare(a.added),
  low: (a, b) => a.price - b.price,
  km: (a, b) => a.km - b.km,
  soh: (a, b) => b.soh - a.soh,
};

function card(c) {
  const name = `${c.model} ${c.trim}`, on = wish.has(c.id);
  const img = c.photo ? `<img src="${c.photo}" alt="${name} ${c.colorName}" loading="lazy">` : carSVG(c.model, c.color, `${name} ${c.colorName} 일러스트`);
  return `<article class="card">
    <div class="card__img">${img}
      <button class="card__wish" type="button" data-wish="${c.id}" aria-pressed="${on}" aria-label="${name} 관심 차량">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.500S3.500 15.500 3.500 9.300A4.700 4.700 0 0 1 12 6.600a4.700 4.700 0 0 1 8.500 2.700c0 6.200-8.500 11.200-8.500 11.200z"/></svg>
      </button>
    </div>
    <h3>${name}</h3>
    <p class="card__meta">${c.year}년 ${c.month}월, ${c.colorName}</p>
    <dl class="card__spec">
      <div><dt>주행거리</dt><dd>${won(c.km)}km</dd></div>
      <div><dt>배터리</dt><dd>${c.soh}%</dd></div>
      <div><dt>오토파일럿</dt><dd>${c.hw}${c.option ? ' + ' + c.option : ''}</dd></div>
    </dl>
    <div class="card__foot">
      <p class="card__price">${won(c.price)}만원</p>
      <button type="button" data-calc="${c.price}" aria-label="${name} 할부 계산">할부 계산</button>
    </div>
  </article>`;
}

function render() {
  const list = CARS.filter(c =>
    (state.model === 'all' || c.model === state.model) &&
    (!state.budget || c.price <= state.budget) &&
    (!state.km || c.km <= state.km) &&
    (!state.wishOnly || wish.has(c.id))
  ).sort(SORT[state.sort]);

  $('#invCount').textContent = `${list.length}대`;
  $('#cards').innerHTML = list.length ? list.map(card).join('') :
    `<div class="empty"><p>${state.wishOnly && !wish.size ? '아직 담은 관심 차량이 없습니다.' : '조건에 맞는 차가 없습니다.'}</p><button type="button" data-reset>전체 매물 보기</button></div>`;

  $('#chips').innerHTML = ['all', ...MODELS].map(m =>
    `<button type="button" data-model="${m}" aria-pressed="${state.model === m}">${m === 'all' ? '전체' : m}</button>`).join('');

  const act = [];
  if (state.budget) act.push(['budget', `${won(state.budget)}만원 이하`]);
  if (state.km) act.push(['km', `${won(state.km)}km 이하`]);
  if (state.wishOnly) act.push(['wishOnly', '관심 차량만']);
  $('#activeFilters').innerHTML = act.map(([k, t]) => `<button type="button" data-clear="${k}" aria-label="${t} 조건 해제">${t} ✕</button>`).join('');

  $('#wishCount').textContent = wish.size;
  $('#wishToggle').setAttribute('aria-pressed', state.wishOnly);
  $('#sort').value = state.sort;
  const f = $('#finder');
  f.model.value = state.model; f.budget.value = state.budget; f.km.value = state.km;
}

// 다시 그린 뒤에도 키보드 포커스를 유지
function rerender(focusSel) { render(); if (focusSel) $(focusSel)?.focus({ preventScroll: true }); }
const goInventory = () => $('#inventory').scrollIntoView();

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.wish) {
    const id = +d.wish; wish.has(id) ? wish.delete(id) : wish.add(id);
    saveWish(); rerender(`[data-wish="${id}"]`);
  } else if (d.model) {
    state.model = d.model; rerender(`#chips [data-model="${d.model}"]`);
  } else if (d.lineup) {
    Object.assign(state, DEFAULTS, { model: d.lineup }); render(); goInventory();
  } else if (d.clear) {
    state[d.clear] = DEFAULTS[d.clear]; render();
  } else if ('reset' in d) {
    Object.assign(state, DEFAULTS); rerender('#chips [data-model="all"]');
  } else if (d.calc) {
    $('#finForm').price.value = d.calc; updateFinance(); $('#finance').scrollIntoView();
  }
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

/* 라인업, 포스터 */
const LINEUP_COLOR = { 'Model 3': 'red', 'Model Y': 'white', 'Model S': 'silver', 'Model X': 'white' };
$('#lineupGrid').innerHTML = MODELS.map(m =>
  `<button type="button" data-lineup="${m}">${carSVG(m, LINEUP_COLOR[m])}<b>${m}</b><span>매물 ${CARS.filter(c => c.model === m).length}대</span></button>`).join('');
$$('[data-car]').forEach(el => { el.innerHTML = carSVG(el.dataset.car, el.dataset.color); });

/* 할부 계산 */
function updateFinance() {
  const f = $('#finForm'), price = +f.price.value, down = +f.down.value, rate = +f.rate.value, term = +f.term.value;
  const { loan, pay } = monthly(price, down, rate, term);
  $('#finPay').textContent = won(Math.round(pay));
  $('#oPrice').textContent = `${won(price)}만원`;
  $('#oDown').textContent = `${down}% (${won(Math.round(price * down / 100))}만원)`;
  $('#oRate').textContent = `연 ${rate.toFixed(1)}%`;
  $('#finSum').textContent = `할부 원금 ${won(Math.round(loan / 10000))}만원, 총 이자 ${won(Math.round((pay * term - loan) / 10000))}만원`;
}
$('#finForm').addEventListener('input', updateFinance);
$('#finForm').addEventListener('submit', e => e.preventDefault());

/* 배터리 게이지 */
const SOH = 94, fill = () => { $('#meterFill').style.transform = `scaleX(${SOH / 100})`; };
$('#sohNum').textContent = SOH;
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

$$('[data-site]').forEach(el => { el.textContent = SITE[el.dataset.site]; });
render(); updateFinance();
