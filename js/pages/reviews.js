import { set, html } from '../core/util.js';
import * as api from '../core/public-api.js';
import { review } from '../core/blocks.js';
import { to } from '../core/site.js';
export default async function (root) {
  let list = [], cases = [], failed = false; try { [list, cases] = await Promise.all([api.getContents('review'), api.getContents('case').catch(() => [])]); } catch (e) { console.error(e); failed = true; }
  set(root, html`<section class="pg"><div class="fp"><div class="pg__head"><h1>고객 후기</h1><p class="muted">게시에 동의한 실제 고객의 후기만 싣습니다.</p></div>
    ${list.length ? html`<div class="revs">${list.map(review)}</div>` : html`<div class="empty"><b>${failed ? '후기를 불러오지 못했습니다' : '아직 등록된 후기가 없습니다'}</b></div>`}</div>
    ${cases.length ? html`<div class="fp"><h2 class="pg__sub">판매 사례</h2><div class="revs">${cases.map(review)}</div></div>` : ''}
    <aside class="wantbox fp-end"><div><h2>지금 판매 중인 차량</h2></div><a class="btn btn--light" href="${to('cars/')}">차량 보기</a></aside></section>`);
}
