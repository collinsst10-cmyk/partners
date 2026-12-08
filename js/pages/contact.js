import { $, $$, set, html, raw } from '../core/util.js';
import * as api from '../core/public-api.js';
import { configured } from '../core/firebase.js';
import { fullName, menuOn } from '../core/model.js';
import { contactLinks } from '../core/detail.js';
import { leadForm } from '../core/leadform.js';
import { battery } from '../core/showcard.js';
import { to } from '../core/site.js';
import * as S from '../core/suite-api.js';
import * as C from '../core/chat.js';

const T = { buy: '구매 상담', visit: '실차 확인 예약', intent: '구매 의사 전달', want: '희망 매물' };
const phoneText = p => String(p || '').replace(/\D/g, '').replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');
const I = {
  chat: html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>`,
  tel: html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/></svg>`
};
// 최근에 본 차량(이 기기에서 이용 통계가 켜져 있을 때만 남는다)
const lastSeen = () => { try { const m = JSON.parse(localStorage.getItem('pview') || '{}'); return Object.entries(m).sort((a, b) => b[1] - a[1])[0]?.[0] || ''; } catch { return ''; } };

export default async function (root, ctx) {
  const { home, dealer: d } = ctx, c = contactLinks(d, home), q = new URLSearchParams(location.search);
  // 들어온 경로에 맞춰 상담 종류를 미리 고른다. 모델만 담긴 링크(입고 알림)는 희망 매물
  let type = T[q.get('type')] ? q.get('type') : q.get('model') ? 'want' : 'buy', vehicle = null, car = null;
  const vid = q.get('v') || lastSeen();
  if (configured && /^[a-z0-9]{6,40}$/.test(vid)) try {
    const x = await api.getVehicle(vid);
    if (x && x.vehicle.status !== 'sold') { vehicle = { id: vid, name: `${fullName(x.vehicle)} (${x.vehicle.stockNo})` }; car = { v: x.vehicle, img: x.media[0]?.s || '' }; }
  } catch (e) { console.error(e); }
  const form = home.formsOpen === true, booking = form ? await S.getBooking().catch(() => null) : null;
  // 채팅은 온라인 접수가 켜져 있어야 서버가 받는다. 꺼져 있으면 전화가 첫 버튼이 된다
  const chatOn = configured && menuOn(home, 'chat') && form;
  const boss = d?.name ? `${d.name} 대표` : '대표';
  const sms = C.smsHref(d?.phone, `[${home.brandName} 상담] `);
  const vq = vehicle ? `v=${vehicle.id}` : '';
  const chatUrl = (p = '') => to('chat/') + ([vq, p].filter(Boolean).join('&').replace(/^./, m => '?' + m));
  const prefill = { model: q.get('model') || '', trim: q.get('trim') || '', purpose: (q.get('purpose') || '').slice(0, 60) };

  set(root, html`<section class="pg pg--form pg--cx">
    <div class="cx" id="cx" data-live="0">
      <div class="cx__ava">${d?.photoUrl ? html`<img src="${d.photoUrl}" alt="" width="84" height="84">` : html`<span aria-hidden="true">${(d?.name || 'P').slice(0, 1)}</span>`}<i></i></div>
      <p class="cx__pill" id="cxp" role="status"></p>
      <h1 id="cxh">상담</h1><p class="cx__sub" id="cxs"></p>
      <div class="cx__cta" id="cxc"></div>
    </div>
    <a class="cx__resume" id="cxr" hidden></a>
    ${car ? html`<div class="cx__sec"><h2>보시던 차량으로 문의</h2><a class="cx__car" href="${chatOn ? chatUrl() : to(`car/?id=${vehicle.id}`)}">
      ${car.img ? html`<img src="${car.img}" alt="" width="86" height="60" loading="lazy">` : html`<span class="cx__ph" aria-hidden="true"></span>`}
      <span><b>${fullName(car.v)}</b><small>${battery(car.v)?.text || ''}</small></span><em>${chatOn ? '이 차로 문의' : '차량 보기'}</em></a></div>` : ''}
    ${chatOn ? html`<div class="cx__sec"><h2>누르면 바로 물어봅니다</h2><div class="cx__chips">${Object.entries(C.QUICK).map(([k, [l]]) => html`<a href="${chatUrl(`q=${k}`)}">${l}</a>`)}</div></div>` : ''}
    ${d?.address || d?.hours ? html`<div class="cx__sec"><h2>전시장</h2><dl class="rows rows--lg">${d.hours ? html`<div><dt>상담 시간</dt><dd>${d.hours}</dd></div>` : ''}${d.address ? html`<div><dt>위치</dt><dd>${d.address} <a class="link" href="https://map.kakao.com/?q=${encodeURIComponent(d.address)}" target="_blank" rel="noopener">지도 보기</a></dd></div>` : ''}</dl></div>` : ''}
    ${form ? html`<div class="cx__sec cx__sec--form"><h2>방문·구매 신청</h2><div class="chips chips--type" role="group" aria-label="상담 종류">${Object.entries(T).map(([k, l]) => html`<button type="button" data-t="${k}" aria-pressed="${k === type}">${l}</button>`)}${menuOn(home, 'sell') ? html`<a href="${to('sell/')}">내 차 판매</a>` : ''}</div></div>` : ''}
    <div id="lf"></div></section>`);

  // 맨 위: 대표가 지금 상담 가능한지에 따라 문구와 첫 버튼이 바뀐다
  const btn = (cls, href, body, ext) => html`<a class="btn ${cls}" href="${href}" ${ext ? raw('target="_blank" rel="noopener"') : ''}>${body}</a>`;
  const subs = [c.tel ? ['tel', c.tel, html`${I.tel}전화 연결`] : null, sms ? ['sms', sms, '문자 보내기'] : null, c.kakao ? ['kakao', c.kakao, '카카오톡', 1] : null].filter(Boolean);
  const row = list => list.length ? html`<div class="cx__row">${list.slice(0, 2).map(([, h, b, e]) => btn('cx__ghost', h, b, e))}</div>` : '';
  const hero = live => {
    $('#cx', root).dataset.live = live ? '1' : '0';
    const P = $('#cxp', root), H = $('#cxh', root), Sb = $('#cxs', root), A = $('#cxc', root);
    P.hidden = !chatOn;
    if (chatOn && live) {
      P.textContent = `${boss} 지금 상담 가능`;
      set(H, html`테슬라만 다루는 대표가<br>지금 바로 답해 드립니다`); Sb.textContent = '채팅이든 전화든, 편한 방법으로';
      set(A, html`${btn('cx__main', chatUrl(), html`${I.chat}실시간 채팅 시작`)}${row(subs)}`);
    } else if (chatOn) {
      P.textContent = d?.hours ? `지금은 자리를 비웠습니다 · ${d.hours}` : '지금은 자리를 비웠습니다';
      set(H, html`질문을 남겨 주시면<br>대표가 직접 답드립니다`); Sb.textContent = '연락처를 남기시면 답장 소식을 문자로 알려 드립니다';
      set(A, html`${btn('cx__main', chatUrl(), html`${I.chat}질문 남기기`)}${row([['cb', chatUrl('cb=1'), html`${I.tel}전화 예약`], ...subs.filter(s => s[0] !== 'tel')])}`);
    } else {
      set(H, html`테슬라만 다루는 대표가<br>직접 상담해 드립니다`); Sb.textContent = d?.phone ? phoneText(d.phone) : '';
      const [first, ...rest] = subs;
      set(A, first ? html`${btn('cx__main', first[1], first[2], first[3])}${row(rest)}` : '');
    }
  };
  hero(false);
  let stop = null;
  if (chatOn) C.watchLive(x => hero(C.liveOn(x))).then(s => { stop = s; }).catch(e => console.error(e));
  if (configured && menuOn(home, 'chat')) {
    // 이미 대화 중인 고객이면 맨 위에 이어서 보여 준다(처음 온 고객은 로그인하지 않는다)
    C.peek().then(async me => {
      const m = me && await C.myConsult(me); if (!m || m.status === 'closed') return;
      const r = $('#cxr', root); r.href = to('chat/'); r.hidden = false;
      set(r, html`<b>${m.custNew ? `${boss} 답장이 도착했습니다` : '진행 중인 상담이 있습니다'}</b><span>${m.lastFrom === 'o' ? `${boss}: ` : '나: '}${m.lastText || ''}</span>`);
      r.classList.toggle('is-new', !!m.custNew);
    }).catch(() => {});
  }
  addEventListener('pagehide', () => stop?.(), { once: true });

  const draw = () => { $$('[data-t]', root).forEach(b => b.setAttribute('aria-pressed', b.dataset.t === type)); if (form || !(c.tel || c.kakao)) leadForm($('#lf'), type, { ...ctx, booking, prefill, topic: q.get('topic'), vehicle: type === 'want' ? null : vehicle }); };
  root.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { type = b.dataset.t; draw(); } });
  draw();
}
