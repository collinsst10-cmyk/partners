// 고객 맞춤 추천 페이지. 고객 정보는 담지 않으며 가격과 판매 상태는 항상 현재 값을 읽는다
import { $, set, html, man, km } from '../core/util.js';
import { configured } from '../core/firebase.js';
import * as api from '../core/public-api.js';
import * as S from '../core/suite-api.js';
import { STATUS, fullName } from '../core/model.js';
import { contactLinks, dealerBlock, shareLink } from '../core/detail.js';
import { to } from '../core/site.js';
import { track, trackOnce } from '../core/track.js';

const paras = t => String(t || '').split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => html`<p>${s}</p>`);
export function proposalView(p, cars, { dealer, home, preview }) {
  const c = contactLinks(dealer, home), form = home.formsOpen === true;
  const rows = (p.items || []).map(i => ({ ...i, v: cars.find(x => x.id === i.vid) })).filter(x => x.v), main = rows.find(r => r.vid === p.mainId && r.v.status !== 'sold') || rows.find(r => r.v.status !== 'sold');
  const list = rows.filter(r => r !== main), gone = (p.items || []).length - rows.length, open = rows.filter(r => r.v.status !== 'sold');
  const img = (v, eager) => v.cover ? html`<img src="${v._pic || api.urls(v.id, v.cover.mid).m}" alt="${fullName(v)}" ${eager ? '' : html`loading="lazy"`} width="1080" height="810">` : html`<span class="noimg">사진 준비 중</span>`;
  const item = (r, big) => { const v = r.v, sold = v.status === 'sold'; const inner = html`<div class="fcar__img">${img(v, big)}${big && !sold ? html`<span class="fcar__tag">대표 PICK</span>` : ''}</div><div class="fcar__b"><span class="st st--${v.status}">${STATUS[v.status]}</span><h2>${fullName(v)}</h2><p class="muted">${[`${v.year}년`, km(v.km), v.extColor].filter(Boolean).join(', ')}</p>${sold ? html`<p>판매가 완료된 차량입니다.</p>` : html`<p class="fcar__p">${man(v.price)}</p>`}${r.reason ? html`<div class="fcar__why">${paras(r.reason)}</div>` : ''}</div>`;
    return sold ? html`<article class="fcar is-sold">${inner}</article>` : html`<a class="fcar ${big ? 'fcar--main' : ''}" href="${to('car/?id=' + v.id)}">${inner}</a>`; };
  return html`<section class="pg pg--for"><div class="fp"><div class="pg__head"><h1>${p.title || '고객님을 위해 고른 차량'}</h1>${p.message ? html`<div class="fmsg">${paras(p.message)}</div>` : ''}</div>
    ${rows.length ? html`<div class="fcars">${main ? item(main, true) : ''}</div>` : html`<div class="empty"><b>골라 드린 차량의 판매가 끝났습니다</b>다른 차량을 다시 추천받아 보세요.</div>`}</div>
    ${list.length ? html`<div class="fcars fcars--rest">${list.map(r => html`<div class="fp fp--mid">${item(r)}</div>`)}</div>` : ''}
    ${gone > 0 ? html`<p class="muted">골라 드린 차량 중 ${gone}대는 판매 목록에서 내려갔습니다.</p>` : ''}
    <div class="fp-end fend"><div class="fact">${open.length > 1 ? html`<a class="btn btn--line" href="${to('compare/?ids=' + open.slice(0, 3).map(r => r.vid).join(','))}">고른 차량 비교</a>` : ''}<button class="btn btn--line" type="button" id="fshare">가족에게 공유</button></div>
    ${dealer?.name ? dealerBlock(dealer, home) : ''}</div></section>
    ${c.tel || c.kakao || form ? html`<div class="fbar">${c.kakao ? html`<a class="btn btn--light" href="${c.kakao}" target="_blank" rel="noopener">카카오톡 상담</a>` : ''}${form ? html`<a class="btn btn--red" href="${to('contact/?type=visit' + (main ? '&v=' + main.vid : ''))}">실차 확인 예약</a>` : c.tel ? html`<a class="btn btn--red" href="${c.tel}">전화 상담</a>` : ''}</div>` : ''}`;
}
export default async function (root, ctx) {
  // 관리자 미리보기: 저장 전 내용을 부모 창에서 받아 같은 화면으로 그린다
  if (new URLSearchParams(location.search).has('preview') && window.parent !== window) {
    addEventListener('message', e => { if (e.origin === location.origin && e.source === parent && e.data?.type === 'for-preview') set(root, proposalView(e.data.p, e.data.cars, e.data)); });
    document.addEventListener('click', e => { if (e.target.closest('a[href],button')) e.preventDefault(); }, true);
    return parent.postMessage({ type: 'for-ready' }, location.origin);
  }
  const id = new URLSearchParams(location.search).get('p') || '';
  const miss = () => set(root, html`<section class="pg"><div class="empty"><b>이 페이지를 볼 수 없습니다</b>공개가 끝났거나 주소가 올바르지 않습니다.<br><a class="btn btn--light" href="${to('cars/')}">판매 중인 차량 보기</a></div></section>`);
  if (!configured || !/^[a-z0-9]{12,40}$/.test(id)) return miss();
  const p = await S.getProposal(id); if (!p) return miss();
  const cars = await S.getVehicles((p.items || []).map(i => i.vid));
  if (p.title) document.title = `${p.title} | ${ctx.home.brandName}`;
  set(root, proposalView(p, cars, ctx)); document.body.classList.add('has-fbar');
  trackOnce('proposal', id, { page: 'for', v: id });
  $('#fshare', root).onclick = () => { track('share', { page: 'for', v: id }); shareLink(document.title, location.href.split('#')[0]); };
}
