import "./press.js";
const SHOW_DELAY = 200;
const LOAD_TIMEOUT = 20000;
// MEMBERS(/club/) 화면: 빨리 열리면 아무것도 안 보이고(200ms 안), 한 번 보이면 최소 0.6초는 보인 뒤 부드럽게 사라진다(깜빡임 방지)
const MIN_SHOWN = 600, FADE = 260;
const BRAND = l => l === 'member'; // 화면 안 로딩(MEMBERS 회원 확인)만. 첫 화면 로딩(customer·detail)은 예전 모양 그대로(사용자 2026-12-17)

// 화면 이동 대기(v4.57): 앱 안에서 다른 화면으로 갈 때 바로 안 뜨면 MEMBERS와 같은 PARTNERS 빛 화면을 띄운다.
// 처음 사이트를 열 때(주소 입력·외부 링크·새로고침)는 예전 그대로다. 고객 화면만(관리용·업무앱 제외)
const de = document.documentElement, P = location.pathname;
const CUSTOMER = !P.includes('/admin/') && !P.includes('/biz/');
const NAV_KEY = 'pl-nav', NAV_SHOW = 250, NAV_MIN = 300, NAV_GIVEUP = 15000;
const MARK = `<span class="page-loading__mark" aria-hidden="true">PARTNERS</span><span class="page-loading__line" aria-hidden="true"></span>`;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ghost = (instant) => {
  const g = document.createElement('div');
  g.className = 'page-loading-ghost' + (instant ? ' is-on' : '');
  g.setAttribute('role', 'status');
  g.setAttribute('aria-label', '화면을 불러오는 중입니다');
  g.innerHTML = MARK;
  document.body.appendChild(g);
  return g;
};
const fadeOut = (g, wait) => { g._t = setTimeout(() => { g.classList.add('is-out'); g._t = setTimeout(() => g.remove(), FADE + 40); }, Math.max(0, wait)); };
// 화면 전체 빛 화면이 이미 떠 있으면(화면 이동 직후 MEMBERS 회원 확인 등) 걷지 않고 그대로 이어 받는다. 사라졌다 다시 뜨는 깜빡임 방지
const adopt = (o) => { const g = document.querySelector('body > .page-loading-ghost'); if (!g) return null; g._o = o; clearTimeout(g._t); g.classList.remove('is-out'); g.classList.add('is-on'); return g; };
// 이 화면이 앱 안 이동으로 열렸는지: 앞 화면이 남긴 표시(빛 화면을 이미 띄웠는지 포함), 아니면 같은 사이트에서 왔고 새로고침이 아닌지
let arrived = (() => {
  if (!CUSTOMER) return null;
  let n = null;
  try { n = JSON.parse(sessionStorage.getItem(NAV_KEY) || 'null'); sessionStorage.removeItem(NAV_KEY); } catch { /* */ }
  const type = performance.getEntriesByType?.('navigation')[0]?.type;
  if (type === 'reload') return null;
  if (n && Date.now() - n.t < NAV_GIVEUP) return { at: n.at || 0 };
  try { const r = new URL(document.referrer); if (r.origin === location.origin && r.href !== location.href) return { at: 0 }; } catch { /* */ }
  return null;
})();

class PageLoading extends HTMLElement {
  #show;
  #timeout;
  #shownAt = 0;
  #over = null;
  #min = MIN_SHOWN;

  connectedCallback() {
    delete this.dataset.state;
    // 앱 안 이동으로 열린 화면의 첫 로딩은 MEMBERS와 같은 빛 화면(화면 전체)으로. 앞 화면에서 이미 보였으면 끊김 없이 바로 이어서
    if (arrived && /^(customer|detail)$/.test(this.getAttribute('layout') || '')) {
      this.setAttribute('layout-nav', ''); this.#min = NAV_MIN; // 화면 이동은 빨리 보여 주는 게 먼저라 최소 시간을 짧게
      if (arrived.at) { this.#over = ghost(true); this.#over._o = this; this.#shownAt = performance.now() - (Date.now() - arrived.at); this.dataset.state = 'loading'; }
    }
    if (/^(customer|detail)$/.test(this.getAttribute('layout') || '')) arrived = null; // 이 화면의 첫 로딩에만. 화면 안 다음 대기는 원래대로
    de.classList.remove('is-nav');
    const brand = BRAND(this.getAttribute('layout')) || this.hasAttribute('layout-nav');
    const mark = brand
      ? `<span class="page-loading__mark" aria-hidden="true">PARTNERS</span><span class="page-loading__line" aria-hidden="true"></span>`
      : `<span class="page-loading__bars" aria-hidden="true"><i></i><i></i><i></i></span>
        <span class="page-loading__type" aria-hidden="true">PARTNERS<small>LOADING</small></span>`;
    this.innerHTML = `
      <div class="page-loading__status" role="status" aria-label="화면을 불러오는 중입니다" hidden>${mark}</div>
      <div class="page-loading__error" hidden>
        <p role="alert">화면을 불러오지 못했습니다</p>
        <button type="button">다시 시도</button>
      </div>`;
    this.querySelector('button').onclick = () => location.reload();
    // HTML에 처음부터 있던 것은 페이지 시작부터, 나중에 끼운 것은 끼운 때부터 센다
    const started = this.hasAttribute('route') ? Number(this.getAttribute('route')) : document.readyState === 'loading' ? 0 : performance.now();
    if (brand && !this.#over && (this.#over = adopt(this))) { this.#shownAt = performance.now(); this.dataset.state = 'loading'; }
    if (!this.#over) this.#show = setTimeout(() => {
      this.dataset.state = 'loading';
      this.#shownAt = performance.now();
      // MEMBERS 로딩: 화면 위에 따로 띄워 머리줄·하단 메뉴까지 덮는다(로딩 중엔 로딩 화면만). 그 밖은 제자리에 보인다
      if (brand) this.#cover();
      else this.firstElementChild.hidden = false;
    }, Math.max(0, SHOW_DELAY - (performance.now() - started)));
    this.#timeout = setTimeout(() => this.fail(), LOAD_TIMEOUT);
  }

  disconnectedCallback() {
    clearTimeout(this.#show);
    clearTimeout(this.#timeout);
    if (this.dataset.state === 'loading') this.#linger();
  }

  #cover() {
    const g = this.#over = document.createElement('div');
    g._o = this;
    g.className = 'page-loading-ghost';
    g.setAttribute('role', 'status');
    g.setAttribute('aria-label', '화면을 불러오는 중입니다');
    g.innerHTML = this.firstElementChild?.innerHTML || '';
    document.body.appendChild(g);
  }

  // 화면이 다 그려져 로딩이 빠졌을 때: 최소 시간을 채운 뒤 서서히 걷어 새 화면이 자연스럽게 드러나게
  #linger() {
    const g = this.#over; this.#over = null;
    if (!g || g._o !== this) return; // 다음 로딩이 이어 받았으면 그쪽이 걷는다
    fadeOut(g, calm() ? 0 : this.#min - (performance.now() - this.#shownAt));
  }

  fail() {
    clearTimeout(this.#show);
    clearTimeout(this.#timeout);
    this.#over?.remove(); this.#over = null;
    this.firstElementChild.hidden = true;
    this.dataset.state = 'error';
    this.lastElementChild.hidden = false;
  }
}

customElements.define('partners-loading', PageLoading);
// 로딩 표시가 없는 화면이면 앞 화면에서 이어 온 빛 화면 표시(is-nav)를 바로 걷는다
if (document.readyState === 'loading') addEventListener('DOMContentLoaded', () => de.classList.remove('is-nav'), { once: true }); else de.classList.remove('is-nav');

// 앞 화면 쪽: 다른 화면으로 떠나는 순간부터 다음 화면이 그려질 때까지. 0.25초 안에 넘어가면 아무것도 안 보인다
if (CUSTOMER) {
  let timer = 0, g = null;
  const reset = () => { clearTimeout(timer); timer = 0; g?.remove(); g = null; };
  const save = at => { try { sessionStorage.setItem(NAV_KEY, JSON.stringify({ t: Date.now(), at })); } catch { /* */ } };
  const leave = (url) => {
    let u; try { u = new URL(url, location.href); } catch { return; }
    if (u.origin !== location.origin || (u.pathname === location.pathname && u.search === location.search)) return;
    if (/\/(admin|biz)\//.test(u.pathname) || /\.(?!html?$)\w{2,5}$/i.test(u.pathname)) return; // 관리 화면·파일(사진·PDF 등)
    if (timer || g) return;
    save(0);
    timer = setTimeout(() => {
      timer = 0; g = ghost(false); save(Date.now());
      setTimeout(reset, NAV_GIVEUP); // 이동이 막히거나 취소됐을 때 되돌림
    }, NAV_SHOW);
  };
  if (window.navigation?.addEventListener) {
    // 링크·버튼·스크립트로 가는 모든 이동(Chrome·삼성 인터넷·안드로이드 앱 안 브라우저, 최신 사파리)
    navigation.addEventListener('navigate', e => { if (!e.hashChange && !e.downloadRequest && e.navigationType !== 'reload' && !e.destination?.sameDocument) leave(e.destination.url); });
    navigation.addEventListener('navigateerror', reset);
  } else {
    // 그 밖(예전 iOS): 링크를 눌렀을 때와 하단 메뉴 전환(site.js의 is-leaving)
    addEventListener('click', e => {
      const a = e.target.closest?.('a[href]');
      if (!a || a.target === '_blank' || a.hasAttribute('download') || e.metaKey || e.ctrlKey || e.shiftKey) return;
      setTimeout(() => { if (!e.defaultPrevented || de.classList.contains('is-leaving')) leave(a.href); });
    });
  }
  addEventListener('pageshow', reset); // 뒤로 가기로 이 화면이 되살아났을 때

  // 누르는 순간 다음 화면 주소를 미리 받아 둔다(Chrome·삼성 인터넷). 화면 스크립트는 실행하지 않는다
  if (HTMLScriptElement.supports?.('speculationrules')) {
    const root = new URL('../../', import.meta.url).pathname, sr = document.createElement('script');
    sr.type = 'speculationrules';
    sr.textContent = JSON.stringify({ prefetch: [{ where: { and: [{ href_matches: root + '*' }, { not: { href_matches: root + '(admin|biz)/*' } }] }, eagerness: 'conservative' }] });
    document.head.appendChild(sr);
  }
}

export function withPageDeadline(pending) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('화면 응답 시간이 초과되었습니다.')), LOAD_TIMEOUT);
  });
  return Promise.race([pending, timeout]).finally(() => clearTimeout(timer));
}
