import { set, html } from '../core/util.js';
import * as api from '../core/public-api.js';
import { STORY_CATS } from '../core/model.js';
import { dealerBlock } from '../core/detail.js';
import { video, paras } from '../core/blocks.js';
import { to } from '../core/site.js';
export default async function (root, { home, dealer }) {
  const [st, yt] = await Promise.all(['story', 'youtube'].map(t => api.getContents(t).catch(e => { console.error(e); return []; })));
  set(root, html`<section class="pg"><div class="fp"><div class="pg__head"><h1>${home.brandName} 이야기</h1><p class="lead-p">테슬라 중고차만 다룹니다. 확인한 것은 수치로 공개하고, 확인하지 못한 것은 미확인으로 표시합니다.</p></div>
    ${dealer?.name ? html`<div class="storyd">${dealerBlock(dealer, home, { cta: true })}</div>` : ''}</div>
    ${STORY_CATS.filter(c => st.some(x => x.category === c)).map(c => html`<section class="gsec fp"><h2>${c}</h2>${st.filter(x => x.category === c).map(x => html`<article class="story">${x.photoUrl ? html`<img src="${x.photoUrl}" alt="" loading="lazy">` : ''}<div><h3>${x.title}</h3>${paras(x.body)}</div></article>`)}</section>`)}
    ${yt.length ? html`<section class="gsec fp"><h2>유튜브</h2><div class="vids">${yt.map(video)}</div></section>` : ''}
    <aside class="wantbox fp-end"><div><h2>지금 판매 중인 차량</h2><p>같은 기준으로 확인한 차량입니다.</p></div><a class="btn btn--light" href="${to('cars/')}">차량 보기</a></aside></section>`);
}
