// 유튜브 영상을 우리 화면 안에서 재생한다(유튜브로 이동하지 않음). 누른 뒤에만 재생기를 만들고, 닫으면 멈춘다.
// 고객 화면(site.js)과 업무앱 HOME(biz/js/today.js)이 함께 쓴다. a[data-video]를 누르면 열린다
import { html, set } from './util.js';

const CSS = `.ytp{position:fixed;inset:0;width:100%;max-width:none;height:100%;max-height:none;margin:0;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);border:0;background:#000;color:#fff;display:flex;flex-direction:column}
.ytp::backdrop{background:#000}
.ytp__top{display:flex;align-items:center;gap:8px;min-height:56px;padding:0 6px 0 18px}
.ytp__top h2{flex:1;min-width:0;margin:0;font:500 15px/1.35 Pretendard,system-ui,sans-serif;color:rgba(255,255,255,.86);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ytp__x{flex:none;width:44px;height:44px;border:0;border-radius:50%;background:transparent;color:#fff;font-size:20px;line-height:1;cursor:pointer}
.ytp__x:focus-visible{outline:2px solid rgba(255,255,255,.6)}
.ytp__box{flex:1;display:flex;align-items:center;justify-content:center;min-height:0;padding:0 0 56px}
.ytp__v{width:100%;max-width:960px;aspect-ratio:16/9;background:#000}
.ytp__v.is-tall{width:auto;height:min(80dvh,calc((100vw - 32px) * 16 / 9));aspect-ratio:9/16;border-radius:12px;overflow:hidden}
.ytp__v iframe{display:block;width:100%;height:100%;border:0}`;

let styled = false;
export function playYT(id, title = '', tall = false) {
  if (!/^[\w-]{11}$/.test(id || '')) return;
  if (!styled) { const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); styled = true; }
  const d = document.createElement('dialog'); d.className = 'ytp'; d.setAttribute('aria-label', title || '영상');
  set(d, html`<div class="ytp__top"><h2>${title}</h2><button type="button" class="ytp__x" data-x aria-label="닫기">✕</button></div>
    <div class="ytp__box"><div class="ytp__v ${tall ? 'is-tall' : ''}"><iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0" title="${title || '영상'}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div></div>`);
  // 휴대폰 뒤로 가기로도 닫힌다
  history.pushState({ ytp: 1 }, '');
  const pop = () => d.close(); addEventListener('popstate', pop, { once: true });
  d.onclick = e => { if (e.target.closest('[data-x]') || e.target.classList.contains('ytp__box')) d.close(); };
  d.onclose = () => { removeEventListener('popstate', pop); document.documentElement.style.overflow = ''; d.remove(); if (history.state?.ytp) history.back(); };
  document.body.append(d); d.showModal(); document.documentElement.style.overflow = 'hidden';
}

// box 안의 a[data-video]를 누르면 새 창 대신 화면 안에서 재생(새 탭 열기·길게 누르기는 그대로)
export function bindVideos(box = document) {
  box.addEventListener('click', e => {
    const a = e.target.closest?.('a[data-video]');
    if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    playYT(a.dataset.video, a.dataset.title || a.querySelector('b')?.textContent?.trim() || '', /\/shorts\//.test(a.href));
  });
}
