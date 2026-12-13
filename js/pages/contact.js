// 상담문의: 대표 프로필, 상담 목적 2×2, 관심 차량 상담, 문자·전화. 목적을 누르면 아래에서 선택창이 올라와 문자(내용 자동 작성)나 전화로 바로 연결한다.
// 다른 화면에서 상담 종류(type·model)를 담아 들어오면 기존 신청 양식을 아래에 그대로 보인다.
import { $, $$, set, html, raw, man } from '../core/util.js';
import * as api from '../core/public-api.js';
import { configured } from '../core/firebase.js';
import { fullName, menuOn } from '../core/model.js';
import { contactLinks } from '../core/detail.js';
import { leadForm } from '../core/leadform.js';
import { openVisit } from '../core/visit-open.js';
import { to, wish } from '../core/site.js';
import * as S from '../core/suite-api.js';
import * as C from '../core/chat.js';
import { monthlyGuess, guessNote, loanTerms, LOAN_MONTHS } from '../core/calc.js';

const T = { buy: '구매 상담', visit: '실차 확인 예약', intent: '구매 의사 전달', want: '희망 매물' };
const svg = p => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`);
const I = {
  car: svg('<path d="m21 8-2 2-1.5-3.7A2 2 0 0 0 15.646 5H8.4a2 2 0 0 0-1.903 1.257L5 10 3 8"/><path d="M7 14h.01M17 14h.01"/><rect width="18" height="8" x="3" y="10" rx="2"/><path d="M5 18v2M19 18v2"/>'),
  cal: svg('<path d="M8 2v4M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>'),
  wallet: svg('<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>'),
  swap: svg('<path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4"/>'),
  heart: svg('<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>'),
  next: svg('<path d="m9 18 6-6-6-6"/>'),
  sms: svg('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'),
  tel: svg('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>'),
  user: svg('<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'),
  copy: svg('<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>')
};
// 상담 목적: 아이콘, 이름, 문자 기본 문구
const GOALS = {
  pick: [I.car, '차량 추천', '안녕하세요. 테슬라 구매를 고민 중인데 차량을 추천받고 싶습니다.'],
  visit: [I.cal, '방문·시승', '안녕하세요. 실제 차량을 확인하고 싶습니다. 방문 가능한 시간이 궁금합니다.'],
  price: [I.wallet, '가격·할부', '안녕하세요. 차량 구매 비용과 할부 조건이 궁금합니다.'],
  sell: [I.swap, '내 차 판매', '안녕하세요. 보유 차량의 매입 또는 대차 상담을 받고 싶습니다.']
};
// 문자 내용 자동 입력이 잘 안 되는 앱 안 브라우저(카카오톡 등)에서는 복사 버튼을 앞에 둔다
const inApp = /KAKAOTALK|Instagram|FBAN|FBAV|NAVER\(inapp|Line\//i.test(navigator.userAgent);

export default async function (root, ctx) {
  const { home, dealer: d } = ctx, c = contactLinks(d, home), q = new URLSearchParams(location.search);
  const digits = String(d?.phone || '').replace(/\D/g, '');
  const form = home.formsOpen === true, legacy = form && !!(T[q.get('type')] || q.get('model'));
  const wishIds = wish.list().slice(0, 12);
  // 차량 상세의 '상담하기'로 들어오면 그 차량을 골라 둔 채 선택창을 연다
  const carQ = /^[a-z0-9]{6,40}$/i.test(q.get('car') || '') ? q.get('car') : '';
  // 차량 상세 '할부 예상'에서 고른 조건(선수금%-개월)
  const lq = (q.get('loan') || '').match(/^(\d{1,3})-(\d{2})$/), loanQ = carQ && lq && +lq[1] <= 100 && LOAN_MONTHS.includes(+lq[2]) ? { down: +lq[1], months: +lq[2] } : null;
  const LT = loanQ ? loanTerms(configured ? await api.getCost().catch(() => null) : null) : null;
  let type = T[q.get('type')] ? q.get('type') : q.get('model') ? 'want' : 'buy', draw = () => {};
  // 방문예약은 차량 상세와 같은 창으로 연다(?v=차량이 있으면 그 차량으로)
  const visitWays = html`<div class="ways">${c.tel ? html`<a href="${c.tel}">전화 상담</a>` : ''}${c.kakao ? html`<a href="${c.kakao}" target="_blank" rel="noopener">카카오톡 상담</a>` : ''}</div>`;
  let visitCar;
  const openV = async () => {
    const vid = q.get('v') || '';
    if (visitCar === undefined) {
      visitCar = null;
      if (configured && /^[a-z0-9]{6,40}$/i.test(vid)) try { const x = await api.getCarInfo(vid); if (x && x.status !== 'sold') visitCar = { ...x, id: vid }; } catch (e) { console.error(e); }
    }
    openVisit({ v: visitCar, media: visitCar?.cover?.mid ? [{ ...api.urls(visitCar.id, visitCar.cover.mid), actual: true }] : [], contact: visitWays, consult: menuOn(home, 'chat') ? () => { location.href = to(`chat/${visitCar ? `?v=${visitCar.id}` : ''}`); } : null });
  };

  set(root, html`<section class="pg pg--cx">
    <div class="cx__me" id="cxme">
      <span class="cx__ava">
        <picture class="cx__portrait${d?.photoUrl ? '' : ' cx__portrait--mobile'}">
          <source media="(max-width:600px)" srcset="${to('assets/brand/partners-mascot.webp')}" type="image/webp">
          <img${d?.photoUrl ? html` src="${d.photoUrl}"` : ''} alt="${d?.name ? `${d.name} 대표` : '대표'}" width="88" height="88" decoding="async">
        </picture>
        ${d?.photoUrl ? '' : I.user}
      </span>
      <h1>대표가 직접 상담합니다.</h1><p>TESLA ONLY</p>
    </div>
    <a class="cx__resume" id="cxr" hidden></a>
    <div class="cx__goals" role="group" aria-label="상담 목적">${Object.entries(GOALS).map(([k, [ic, l]]) => html`<button type="button" class="cx__goal" data-goal="${k}">${ic}<b>${l}</b></button>`)}</div>
    ${wishIds.length ? html`<button type="button" class="cx__wish" data-goal="wish">${I.heart}<b>관심 차량 상담</b><span class="cx__n">${wishIds.length}</span>${I.next}</button>` : ''}
    <div class="cx__direct">
      ${digits ? html`<a class="cx__btn cx__btn--sms" href="${C.smsHref(digits)}" data-ev="cta" data-v="sms">${I.sms}<b>문자 상담</b></a><a class="cx__btn cx__btn--tel" href="${c.tel}" data-ev="tel">${I.tel}<b>전화 상담</b></a>`
        : c.kakao ? html`<a class="cx__btn cx__btn--tel" href="${c.kakao}" target="_blank" rel="noopener" data-ev="kakao"><b>카카오톡 상담</b></a>` : ''}
    </div>
    ${legacy ? html`<div class="cx__form"><div class="chips chips--type" role="group" aria-label="상담 종류">${Object.entries(T).map(([k, l]) => html`<button type="button" data-t="${k}">${l}</button>`)}${menuOn(home, 'sell') ? html`<a href="${to('sell/')}">내 차 판매</a>` : ''}</div></div>` : ''}
    <div id="lf"></div>
    <button type="button" class="infolink" data-info>사업자 정보</button>
  </section>
  <div class="cx__sheet" id="cxs" hidden><div class="cx__dim" data-close></div><div class="cx__panel" role="dialog" aria-modal="true" aria-labelledby="cxst"><span class="cx__grip" aria-hidden="true"></span><div id="cxsb"></div></div></div>`);

  /* ---------- 선택창 ---------- */
  const sheet = $('#cxs', root), body = $('#cxsb', root);
  let cars = null, pickId = '', goal = '';
  const msgFor = () => {
    if (goal !== 'wish') return GOALS[goal][2];
    const v = cars?.find(x => x.id === pickId);
    const loan = loanQ && v?.id === carQ && v.price ? `\n할부 희망: ${guessNote(LT, loanQ)} 시 월 약 ${monthlyGuess(v.price, LT, loanQ).toLocaleString()}만원(예상)` : '';
    const hi = loan ? '안녕하세요. 이 차량 할부 상담을 받고 싶습니다.' : '안녕하세요. 관심 차량 상담을 받고 싶습니다.';
    return v ? `${hi}\n${fullName(v)} · ${man(v.price)}${loan}\n${new URL(to(`car/?id=${v.id}`), location.href).href}` : hi;
  };
  const thumb = v => v.img ? html`<img src="${v.img}" alt="" width="64" height="44" loading="lazy">` : html`<i></i>`;
  const drawSheet = () => {
    const [ic, label] = goal === 'wish' ? loanQ ? [I.wallet, '할부 상담'] : [I.heart, carQ ? '이 차량 상담' : '관심 차량 상담'] : GOALS[goal];
    const live = cars?.filter(v => v.status !== 'sold') || [], sold = cars?.filter(v => v.status === 'sold') || [];
    const v = goal === 'wish' ? pickId : goal, noCar = goal === 'wish' && cars && !live.length;
    set(body, html`<h2 id="cxst" class="cx__st">${ic}${label}</h2>
      ${goal === 'wish' ? (cars ? html`<ul class="cx__cars" role="radiogroup" aria-label="문의할 차량">${live.map(x => html`<li><button type="button" role="radio" data-car="${x.id}" aria-checked="${x.id === pickId}">${thumb(x)}<span><b>${fullName(x)}</b><small>${man(x.price)}</small></span></button></li>`)}${sold.map(x => html`<li><span class="cx__sold">${thumb(x)}<span><b>${fullName(x)}</b><small>판매 완료</small></span></span></li>`)}</ul>` : html`<p class="cx__wait">불러오는 중</p>`) : ''}
      ${noCar ? '' : digits ? html`<div class="cx__acts">
        <a class="cx__btn cx__btn--sms" href="${C.smsHref(digits, msgFor())}" data-ev="cta" data-v="${v}">${I.sms}<b>문자로 문의하기</b></a>
        <a class="cx__btn cx__btn--tel" href="${c.tel}" data-ev="tel" data-v="${v}">${I.tel}<b>전화로 문의하기</b></a></div>
        <button type="button" class="cx__copy${inApp ? ' is-on' : ''}" data-copy>${I.copy}<span>${inApp ? '문구 복사 후 문자에 붙여 넣기' : '문구 복사'}</span></button>`
        : c.kakao ? html`<div class="cx__acts"><a class="cx__btn cx__btn--tel" href="${c.kakao}" target="_blank" rel="noopener" data-ev="kakao"><b>카카오톡으로 문의하기</b></a></div>` : ''}`);
  };
  const open = async g => {
    goal = g; drawSheet(); sheet.hidden = false; requestAnimationFrame(() => sheet.classList.add('is-open'));
    document.documentElement.style.overflow = 'hidden';
    if (g === 'wish' && !cars) {
      const list = await Promise.all((carQ ? [carQ, ...wishIds.filter(x => x !== carQ)] : wishIds).map(id => configured ? api.getCarInfo(id).catch(() => null) : null));
      cars = list.filter(Boolean).map(x => ({ ...x, img: x.status === 'sold' ? '' : api.coverOf(x) }));
      pickId = cars.find(x => x.status !== 'sold')?.id || '';
      if (goal === 'wish') drawSheet();
    }
  };
  const close = () => { sheet.classList.remove('is-open'); document.documentElement.style.overflow = ''; setTimeout(() => { sheet.hidden = true; }, 200); };
  root.addEventListener('click', async e => {
    const g = e.target.closest('[data-goal]');
    // 온라인 접수가 켜져 있으면 내 차 판매는 전용 화면(차량·사진·연락처)으로 보낸다
    if (g?.dataset.goal === 'sell' && form && menuOn(home, 'sell')) { location.href = to('sell/'); return; }
    if (g?.dataset.goal === 'visit' && form && configured) return openV();
    if (g) return open(g.dataset.goal);
    if (e.target.closest('[data-close]')) return close();
    const car = e.target.closest('[data-car]'); if (car) { pickId = car.dataset.car; return drawSheet(); }
    const cp = e.target.closest('[data-copy]');
    if (cp) { try { await navigator.clipboard.writeText(msgFor()); $('span', cp).textContent = '복사했습니다'; } catch { $('span', cp).textContent = '복사하지 못했습니다'; } return; }
    if (e.target.closest('[data-visit-open]')) return openV();
    const t = e.target.closest('[data-t]'); if (t) { type = t.dataset.t; draw(); }
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) close(); });
  // 손잡이를 아래로 끌어 닫기
  let y0 = null;
  sheet.addEventListener('touchstart', e => { if (e.target.closest('.cx__grip, .cx__st')) y0 = e.touches[0].clientY; }, { passive: true });
  sheet.addEventListener('touchend', e => { if (y0 != null && e.changedTouches[0].clientY - y0 > 60) close(); y0 = null; });
  if (carQ) open('wish');

  /* ---------- 진행 중인 채팅, 대표 상담 가능 표시(초록 테두리) ---------- */
  let stop = null;
  if (configured && menuOn(home, 'chat')) {
    if (form) C.watchLive(x => $('#cxme', root)?.classList.toggle('is-live', C.liveOn(x))).then(s => { stop = s; }).catch(() => {});
    C.peek().then(async me => {
      const m = me && await C.myConsult(me); if (!m || m.status === 'closed') return;
      const r = $('#cxr', root); r.href = to('chat/'); r.hidden = false; r.classList.toggle('is-new', !!m.custNew);
      set(r, html`${I.sms}<b>${m.custNew ? '대표 답장 도착' : '진행 중인 상담'}</b>${I.next}`);
    }).catch(() => {});
  }
  addEventListener('pagehide', () => stop?.(), { once: true });

  /* ---------- 기존 신청 양식: 다른 화면에서 상담 종류를 담아 들어왔거나 연락처가 하나도 없을 때 ---------- */
  if (!(legacy || (form && !(c.tel || c.kakao)))) return;
  let vehicle = null; const vid = q.get('v') || '';
  if (configured && /^[a-z0-9]{6,40}$/.test(vid)) try { const x = await api.getCarInfo(vid); if (x && x.status !== 'sold') vehicle = { id: vid, name: `${fullName(x)} (${x.stockNo})` }; } catch (e) { console.error(e); }
  const booking = await S.getBooking().catch(() => null);
  const prefill = { model: q.get('model') || '', trim: q.get('trim') || '', purpose: (q.get('purpose') || '').slice(0, 60) };
  draw = () => { $$('[data-t]', root).forEach(b => b.setAttribute('aria-pressed', b.dataset.t === type)); if (type === 'visit') { set($('#lf'), html`<button type="button" class="btn btn--red" data-visit-open>방문 날짜·시간 고르기</button>`); return openV(); } leadForm($('#lf'), type, { ...ctx, booking, prefill, topic: q.get('topic'), vehicle: type === 'want' ? null : vehicle }); };
  draw();
  if (legacy) $('.cx__form', root)?.scrollIntoView({ block: 'start' });
}
