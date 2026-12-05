// 디지털 쇼룸의 차량 카드. HOME의 카드(card.js)와는 별개다
import { html, raw, man, num, km } from './util.js';
import { STATUS, fullName, isArrival, priceDrop } from './model.js';
import * as api from './public-api.js';
import { monthlyGuess } from './calc.js';
import { wish, compare, to } from './site.js';

export const heart = raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5S3.5 15.500 3.500 9.300A4.700 4.700 0 0 1 12 6.600a4.700 4.700 0 0 1 8.500 2.700c0 6.200-8.500 11.200-8.500 11.200z"/></svg>');
// 실제 등록일, 가격 변경 기록, 관리자 추천, 관리자 화면이 집계한 관심 변화에 근거한 표시만. 카드가 복잡해지지 않게 2개까지
export const badges = (v, featured, hot) => [v.status !== 'available' && STATUS[v.status], priceDrop(v) && '가격 인하', hot === 'rising' && v.status === 'available' && '관심 증가', isArrival(v) && 'NEW',
  featured && v.status === 'available' && 'PARTNERS PICK', hot === 'steady' && v.status === 'available' && '꾸준한 관심'].filter(Boolean).slice(0, 2);
export const metaText = v => [v.year ? `${v.year}년식` : '', v.km == null ? '' : km(v.km), v.extColor].filter(Boolean).join(' · ');
const first = t => String(t || '').split(/\n+/).map(s => s.trim()).find(Boolean) || '';
// 구매 판단에 바로 쓰는 확인된 정보만. 미확인 항목은 카드에 쓰지 않는다(상세에서 미확인으로 표시)
export const facts = v => [v.ev?.soh != null && `배터리 ${v.ev.soh}%`, ['HW3', 'HW4'].includes(v.tesla?.hw) && v.tesla.hw,
  v.tesla?.ap === 'fsd' ? 'FSD' : v.tesla?.ap === 'eap' ? 'EAP' : '', v.condition?.accident?.v === 'none' && '사고 없음 확인'].filter(Boolean);

export function showCard(v, { eager, featured, hot, rate } = {}) {
  const mo = monthlyGuess(v.price, rate), name = fullName(v), u = api.urls(v.id, v.cover.mid), b = badges(v, featured, hot), note = first(v.dealerNote), was = priceDrop(v);
  return html`<article class="car ${v.status === 'contract' ? 'car--wait' : ''}" data-car="${v.id}" style="--bg:url('${u.s}')">
    <div class="car__img"><img src="${u.m}" srcset="${u.s} 480w, ${u.m} 1080w" sizes="(min-width:1100px) 400px, (min-width:720px) 46vw, 100vw" alt="${name}" ${eager ? raw('fetchpriority="high"') : raw('loading="lazy"')} decoding="async" width="1080" height="675">
      ${b.length ? html`<p class="car__tags">${b.map(x => html`<span>${x}</span>`)}</p>` : ''}
      <button class="car__wish" type="button" data-wish="${v.id}" aria-pressed="${wish.has(v.id)}" aria-label="${name} 관심 차량">${heart}</button></div>
    <div class="car__body">
      <div class="car__row"><h2><a class="car__link" href="${to('car/?id=' + v.id)}">${v.make === 'Tesla' ? '' : v.make + ' '}${v.model}<small>${v.trim}</small></a></h2>
        <p class="car__price">${was ? html`<s><span class="sr">이전 판매 가격 </span>${num(was)}</s>` : ''}<b>${man(v.price)}</b>${mo ? html`<small class="car__mo">월 약 ${num(mo)}만원</small>` : ''}</p></div>
      <div class="car__row car__row--m"><p class="car__meta">${metaText(v)}</p><button class="car__cmp" type="button" data-cmp="${v.id}" aria-pressed="${compare.has(v.id)}" aria-label="${name} 비교">${compare.has(v.id) ? '비교 담김' : '비교'}</button></div>
      ${facts(v).length ? html`<ul class="car__facts" aria-label="확인된 정보">${facts(v).map(f => html`<li>${f}</li>`)}</ul>` : ''}
      ${note ? html`<p class="car__note">${note}</p>` : ''}
    </div></article>`;
}
export const miniCard = v => html`<a class="rel" href="${to('car/?id=' + v.id)}" data-car="${v.id}"><img src="${api.urls(v.id, v.cover.mid).s}" alt="" loading="lazy" decoding="async" width="480" height="300"><b>${v.make === 'Tesla' ? '' : v.make + ' '}${v.model}</b><small>${v.trim}</small><em>${man(v.price)}</em></a>`;
