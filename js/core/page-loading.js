import "./press.js";
const SHOW_DELAY = 200;
const LOAD_TIMEOUT = 20000;

class PageLoading extends HTMLElement {
  #show;
  #timeout;

  connectedCallback() {
    delete this.dataset.state;
    this.innerHTML = `
      <div class="page-loading__status" role="status" aria-label="화면을 불러오는 중입니다" hidden>
        <span class="page-loading__bars" aria-hidden="true"><i></i><i></i><i></i></span>
        <span class="page-loading__type" aria-hidden="true">PARTNERS<small>LOADING</small></span>
      </div>
      <div class="page-loading__error" hidden>
        <p role="alert">화면을 불러오지 못했습니다</p>
        <button type="button">다시 시도</button>
      </div>`;
    this.querySelector('button').onclick = () => location.reload();
    const started = Number(this.getAttribute('route'));
    this.#show = setTimeout(() => {
      this.dataset.state = 'loading';
      this.firstElementChild.hidden = false;
    }, Math.max(0, SHOW_DELAY - (performance.now() - started)));
    this.#timeout = setTimeout(() => this.fail(), LOAD_TIMEOUT);
  }

  disconnectedCallback() {
    clearTimeout(this.#show);
    clearTimeout(this.#timeout);
  }

  fail() {
    this.disconnectedCallback();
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
