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

// 새 배포 직후 휴대폰에 남은 옛 화면 부품과 새 부품이 섞이면 모듈 연결이 실패해 화면이 비어 버린다(v3.91).
// 고객 화면 진입 스크립트가 시작 표시(window.__pOK)를 남기지 못했으면 저장본을 비우고 한 번만 다시 연다. 그래도 안 되면 '다시 시도' 안내.
export async function heal() {
  const k = 'pheal:' + location.pathname;
  try { if (sessionStorage.getItem(k)) throw 0; sessionStorage.setItem(k, '1'); } catch { document.querySelectorAll('partners-loading').forEach(l => l.fail?.()); return false; }
  try { if (self.caches) await Promise.all((await caches.keys()).filter(n => n.startsWith('partners-')).map(n => caches.delete(n))); } catch {}
  location.reload(); return true;
}
if (!/\/(admin|biz)\//.test(location.pathname)) addEventListener('load', () => {
  if (window.__pOK) { try { sessionStorage.removeItem('pheal:' + location.pathname); } catch {} return; }
  if (document.querySelector('script[type=module][src$="/site.js"],script[type=module][src$="/car.js"],script[type=module][src$="js/main.js"]')) heal();
});
