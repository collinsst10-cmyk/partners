import { $, $$, set, html } from '../core/util.js';
import * as api from '../core/public-api.js';
import { configured } from '../core/firebase.js';
import { fullName, menuOn } from '../core/model.js';
import { contactLinks } from '../core/detail.js';
import { leadForm } from '../core/leadform.js';
import { to } from '../core/site.js';
import * as S from '../core/suite-api.js';

const T = { buy: '구매 상담', visit: '실차 확인 예약', intent: '구매 의사 전달', want: '희망 매물' };
export default async function (root, ctx) {
  const { home, dealer: d } = ctx, c = contactLinks(d, home), q = new URLSearchParams(location.search);
  // 들어온 경로에 맞춰 상담 종류를 미리 고른다. 모델만 담긴 링크(입고 알림)는 희망 매물
  let type = T[q.get('type')] ? q.get('type') : q.get('model') ? 'want' : 'buy', vehicle = null;
  const vid = q.get('v') || '';
  if (configured && /^[a-z0-9]{6,40}$/.test(vid)) try { const x = await api.getVehicle(vid); if (x && x.vehicle.status !== 'sold') vehicle = { id: vid, name: `${fullName(x.vehicle)} (${x.vehicle.stockNo})` }; } catch (e) { console.error(e); }
  const form = home.formsOpen === true, booking = form ? await S.getBooking().catch(() => null) : null;
  const prefill = { model: q.get('model') || '', trim: q.get('trim') || '', purpose: (q.get('purpose') || '').slice(0, 60) };
  set(root, html`<section class="pg pg--form"><div class="pg__head"><h1>상담</h1></div>
    ${menuOn(home, 'chat') ? html`<a class="chatcta" href="${to('chat/')}${vehicle ? `?v=${vehicle.id}` : ''}"><span class="chatcta__dot" aria-hidden="true"></span><b>대표와 상담하기</b><span>대표에게 직접 묻고 실시간으로 답을 받으세요</span></a>` : ''}
    ${c.tel || c.kakao ? html`<div class="direct">${c.kakao ? html`<a href="${c.kakao}" target="_blank" rel="noopener"><b>카카오톡 상담</b><span>사진과 질문을 편하게</span></a>` : ''}${c.tel ? html`<a href="${c.tel}"><b>전화 상담</b><span>${d.phone}</span></a>` : ''}</div>` : ''}
    ${d?.address || d?.hours ? html`<dl class="rows rows--lg">${d.hours ? html`<div><dt>상담 시간</dt><dd>${d.hours}</dd></div>` : ''}${d.address ? html`<div><dt>전시장</dt><dd>${d.address} <a class="link" href="https://map.kakao.com/?q=${encodeURIComponent(d.address)}" target="_blank" rel="noopener">지도 보기</a></dd></div>` : ''}</dl>` : ''}
    ${form ? html`<div class="chips chips--type" role="group" aria-label="상담 종류">${Object.entries(T).map(([k, l]) => html`<button type="button" data-t="${k}" aria-pressed="${k === type}">${l}</button>`)}${menuOn(home, 'sell') ? html`<a href="${to('sell/')}">내 차 판매</a>` : ''}</div>` : ''}
    <div id="lf"></div></section>`);
  const draw = () => { $$('[data-t]', root).forEach(b => b.setAttribute('aria-pressed', b.dataset.t === type)); if (form || !(c.tel || c.kakao)) leadForm($('#lf'), type, { ...ctx, booking, prefill, topic: q.get('topic'), vehicle: type === 'want' ? null : vehicle }); };
  root.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { type = b.dataset.t; draw(); } });
  draw();
}
