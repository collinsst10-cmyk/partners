// 목록용 차량 카드
import { html, raw, man, km } from './util.js';
import { STATUS, fullName, isArrival } from './model.js';
import * as api from './public-api.js';
import { wish, compare, to } from './site.js';

export const pic = (v, sizes, eager) => { const u = api.urls(v.id, v.cover.mid); return html`<img src="${u.m}" srcset="${u.s} 480w, ${u.m} 1080w" sizes="${sizes}" alt="${fullName(v)}" ${eager ? '' : raw('loading="lazy"')} width="1080" height="810">`; };
export function card(v, opt = {}) {
  const name = fullName(v);
  return html`<article class="card">
    <div class="card__img">${pic(v, '(min-width:1100px) 30vw, (min-width:720px) 46vw, 92vw', opt.eager)}
      <button class="card__wish" type="button" data-wish="${v.id}" aria-pressed="${wish.has(v.id)}" aria-label="${name} 관심 차량">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5S3.5 15.5 3.5 9.3A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.7c0 6.2-8.5 11.2-8.5 11.2z"/></svg>
      </button></div>
    <p class="card__top"><span class="st st--${v.status}">${STATUS[v.status]}</span>${isArrival(v) ? html`<span class="newtag">신규 입고</span>` : ''}</p>
    ${opt.note ? html`<p class="card__note">${opt.note}</p>` : ''}<h3><a class="card__link" href="${to('car/?id=' + v.id)}">${name}</a></h3>
    <p class="card__meta">${[`${v.year}년`, km(v.km), v.extColor, v.ev.soh != null ? `배터리 ${v.ev.soh}%` : ''].filter(Boolean).join(', ')}</p>
    <div class="card__foot"><p class="card__price">${man(v.price)}</p>
      ${opt.compare ? html`<button type="button" data-cmp="${v.id}" aria-pressed="${compare.has(v.id)}">${compare.has(v.id) ? '비교 담김' : '비교 담기'}</button>` : html`<button type="button" data-calc="${v.price}" aria-label="${name} 할부 계산">할부 계산</button>`}</div>
  </article>`;
}
