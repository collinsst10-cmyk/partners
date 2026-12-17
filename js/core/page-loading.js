import "./press.js";
const SHOW_DELAY = 200;
const LOAD_TIMEOUT = 20000;
// MEMBERS(/club/) 화면: 빨리 열리면 아무것도 안 보이고(200ms 안), 한 번 보이면 최소 0.6초는 보인 뒤 부드럽게 사라진다(깜빡임 방지)
const MIN_SHOWN = 600, FADE = 260;
const BRAND = l => l === 'member'; // 화면 안 로딩(MEMBERS 회원 확인)만. 첫 화면 로딩(customer·detail)은 예전 모양 그대로(사용자 2026-12-17)

class PageLoading extends HTMLElement {
  #show;
  #timeout;
  #shownAt = 0;
  #over = null;

  connectedCallback() {
    delete this.dataset.state;
    const mark = BRAND(this.getAttribute('layout'))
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
    this.#show = setTimeout(() => {
      this.dataset.state = 'loading';
      this.#shownAt = performance.now();
      // MEMBERS 로딩: 화면 위에 따로 띄워 머리줄·하단 메뉴까지 덮는다(로딩 중엔 로딩 화면만). 그 밖은 제자리에 보인다
      if (BRAND(this.getAttribute('layout'))) this.#cover();
      else this.firstElementChild.hidden = false;
    }, Math.max(0, SHOW_DELAY - (performance.now() - started)));
    this.#timeout = setTimeout(() => this.fail(), LOAD_TIMEOUT);
  }

  disconnectedCallback() {
    clearTimeout(this.#show);
    clearTimeout(this.#timeout);
    if (this.dataset.state === 'loading' && BRAND(this.getAttribute('layout'))) this.#linger();
  }

  #cover() {
    const g = this.#over = document.createElement('div');
    g.className = 'page-loading-ghost';
    g.setAttribute('role', 'status');
    g.setAttribute('aria-label', '화면을 불러오는 중입니다');
    g.innerHTML = this.firstElementChild?.innerHTML || '';
    document.body.appendChild(g);
  }

  // 화면이 다 그려져 로딩이 빠졌을 때: 최소 시간을 채운 뒤 서서히 걷어 새 화면이 자연스럽게 드러나게
  #linger() {
    const g = this.#over; this.#over = null;
    if (!g) return;
    const wait = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Math.max(0, MIN_SHOWN - (performance.now() - this.#shownAt));
    setTimeout(() => { g.classList.add('is-out'); setTimeout(() => g.remove(), FADE + 40); }, wait);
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

export function withPageDeadline(pending) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('화면 응답 시간이 초과되었습니다.')), LOAD_TIMEOUT);
  });
  return Promise.race([pending, timeout]).finally(() => clearTimeout(timer));
}
