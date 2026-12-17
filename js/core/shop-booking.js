// 제휴 매장 예약(v4.29): 회원 CARE '교체·위치 교환 예약'·'점검·정비 예약'에서 매장 → 날짜·시간 → 확인 순서로 보낸다.
// 방문예약(visit-booking.js)과 같은 아래에서 올라오는 한 화면 창·달력 모양(css/visit.css)을 쓰고, 버튼은 회원 금색.
// 요청은 memberRequests(shopId·date·time)로 저장되고 서버가 업무앱과 그 매장 휴대폰에 알린다. 확정은 매장이 전용 링크에서 한다
import { $, html, raw, set } from './util.js';
import { sheet } from './asksheet.js';
import { to } from './site.js';
import { SHOP_CONSENT } from './model.js';
import { dayLabel, seoulToday, weekday, bookingTimes } from './suite-api.js';

const DAYS = '일월화수목금토';
export const WORK = { tire: '타이어 교체·위치 교환', care: '점검·정비' };
const SHORT = { tire: '타이어', care: '점검·정비' };
const TITLE = ['어느 매장으로 갈까요?', '언제 가시겠어요?', '예약 내용을 확인해 주세요.'];
const offset = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const monthOffset = (m, d) => { const [y, i] = m.split('-').map(Number); return new Date(Date.UTC(y, i - 1 + d, 1)).toISOString().slice(0, 7); };
const off = b => b ? raw('disabled') : '';
const icon = d => raw(`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`);
const PIN = '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>';

// 이 일을 받는 공개 매장(대표가 업무앱에서 등록·공개한 것만)
export const shopsFor = (cat, kind) => (cat || []).filter(s => s.kind === 'shop' && s.on === true && (!s.works?.length || s.works.includes(kind)));

const css = () => {
  if (document.querySelector('link[href$="css/visit.css"]')) return Promise.resolve();
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = to('css/visit.css'); document.head.append(l);
  return new Promise(r => { l.onload = l.onerror = r; });
};

/* shops: 고를 수 있는 매장, car: 회원 차량, send(r): 요청 저장(member.request), item: 고른 상품(선택) */
export async function openShopBooking({ kind, shops, car, item, send }) {
  await css();
  const today = seoulToday(), first = offset(today, 1), last = offset(today, 30);
  let step = shops.length === 1 ? 1 : 0, shop = shops.length === 1 ? shops[0] : null, month = first.slice(0, 7), date = '', time = '', note = '', sending = false, error = '', done = false, shown = step, agree = false, terms = false;
  const closed = () => new Set((shop?.closed || []).map(Number));
  const okDay = d => d >= first && d <= last && !closed().has(weekday(d));
  const times = () => bookingTimes({ from: shop?.from || '10:00', to: shop?.to || '18:00', step: 60 });
  const when = () => `${dayLabel(date)} · ${time}`;
  const can = () => !sending && [() => !!shop, () => !!(date && time), () => agree][step]();
  const shopRow = (s, pick = false) => html`<button type="button" class="sb-shop" data-act="shop:${s.id}" aria-pressed="${pick && shop?.id === s.id}">
    <span class="sb-shop__i">${icon(PIN)}</span><span class="sb-shop__m"><b>${s.name}</b><small>${[s.area, (s.works?.length ? s.works : Object.keys(WORK)).map(k => SHORT[k]).filter(Boolean).join(' · ')].filter(Boolean).join(' · ')}</small></span></button>`;

  function calendar() {
    const f = `${month}-01`, count = Number(offset(`${monthOffset(month, 1)}-01`, -1).slice(-2));
    return html`<div class="visit-month"><button type="button" data-act="month:-1" aria-label="이전 달" ${off(month <= first.slice(0, 7))}>‹</button><b>${month.replace('-', '년 ')}월</b><button type="button" data-act="month:1" aria-label="다음 달" ${off(month >= last.slice(0, 7))}>›</button></div>
      <div class="visit-calendar" role="group" aria-label="예약 날짜">${[...DAYS].map(d => html`<span>${d}</span>`)}${Array.from({ length: weekday(f) }, () => html`<span></span>`)}${Array.from({ length: count }, (_, i) => {
        const d = offset(f, i); return html`<button type="button" data-act="date:${d}" aria-label="${dayLabel(d)}" aria-pressed="${d === date}" ${off(!okDay(d))}>${i + 1}</button>`; })}</div>`;
  }
  const pages = [
    () => html`<div class="sb-list" role="group" aria-label="제휴 매장">${shops.map(s => shopRow(s, true))}</div><p class="sb-note">PARTNERS가 직접 확인한 제휴 매장이에요.</p>`,
    () => html`${calendar()}${date ? html`<div class="visit-time"><div class="visit-sub"><b>${dayLabel(date)} 시간</b></div><div class="visit-times" role="group" aria-label="예약 시간">${times().map(t => html`<button type="button" data-act="time:${t}" aria-pressed="${t === time}">${t}</button>`)}</div></div>` : html`<p class="visit-hint">날짜를 고르면 시간이 나와요.</p>`}`,
    () => html`<dl class="sb-sum"><div><dt>매장</dt><dd><b>${shop.name}</b>${shop.area ? html`<small>${shop.area}</small>` : ''}</dd></div><div><dt>일정</dt><dd><b>${when()}</b></dd></div><div><dt>작업</dt><dd>${item?.name || WORK[kind]}</dd></div>${car ? html`<div><dt>차량</dt><dd>${car.name}</dd></div>` : ''}</dl>
      <label class="sb-in"><span>매장에 남길 말 <small>선택</small></span><input name="note" maxlength="200" value="${note}" placeholder="${kind === 'tire' ? '예: 앞바퀴 소음이 있어요' : '예: 에어컨 필터도 같이'}" autocomplete="off"></label>
      <div class="sb-ok"><button type="button" class="sb-agree" role="checkbox" aria-checked="${agree}" data-act="agree">${icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>')}<span>매장에 예약 정보 제공 동의 <small>필수</small></span></button><button type="button" class="sb-more" data-act="terms" aria-expanded="${terms}">${terms ? '접기' : '내용'}</button></div>
      ${terms ? html`<dl class="sb-terms"><div><dt>받는 곳</dt><dd>${shop.name}</dd></div><div><dt>항목</dt><dd>이름, 휴대전화 번호, 차량 모델, 예약 일시·작업, 남길 말</dd></div><div><dt>목적</dt><dd>예약 확인과 작업 연락</dd></div><div><dt>보유 기간</dt><dd>예약한 작업이 끝날 때까지. 매장 예약 화면에는 예약일 7일 뒤까지 보여요.</dd></div></dl>
      <p class="sb-note">동의하지 않아도 대표에게 전용 상담으로 예약을 부탁할 수 있어요.</p>` : ''}`,
  ];
  const doneView = () => html`<div class="visit-done" role="status">
    <div class="vd-head"><svg class="vd-check" viewBox="0 0 56 56" width="56" height="56" aria-hidden="true"><circle cx="28" cy="28" r="26.5"/><circle cx="28" cy="28" r="21"/><path d="M19 28.5l6 6 12-13"/></svg>
      <p class="vd-eyebrow">BOOKING REQUESTED</p><h3 tabindex="-1">예약 요청 완료</h3><p class="vd-sub">매장이 확인하면 알림으로 알려 드려요.</p></div>
    <div class="vd-card"><div class="vd-info"><b class="vd-model">${shop.name}</b><small>${[shop.area, item?.name || WORK[kind]].filter(Boolean).join(' · ')}</small><hr>
      <p class="vd-when"><small>예약 희망</small><b>${when()}</b></p><p class="vd-state"><i></i>매장 확인 대기 중 <small>· 아직 확정 전이에요</small></p></div></div>
    <ol class="vd-steps" aria-label="예약 진행 단계">${['요청 완료', '매장 확인', '예약 확정'].map((t, i) => html`<li class="${i === 0 ? 'is-on' : ''}"><span>${icon(['<path d="M5 12.5l4.5 4.5L19 7.5"/>', PIN, '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M9 15.5l2 2 4-4"/>'][i])}</span><small>${t}</small></li>`)}</ol></div>`;

  function draw(body) {
    const move = shown === step || done ? '' : step > shown ? ' is-fwd' : ' is-back'; shown = step;
    body.closest('dialog')?.classList.toggle('is-done', done);
    set(body, html`<div class="visit-flow">${done ? '' : html`<div class="visit-progress" aria-hidden="true">${TITLE.map((_, i) => html`<i class="${i <= step ? 'is-active' : ''}"></i>`)}</div>`}
      <div class="visit-content${step === 1 && !done ? ' is-fill' : ''}${move}">${done ? doneView() : html`<h3 tabindex="-1">${TITLE[step]}</h3>${step === 1 ? html`<p class="sb-at">${icon(PIN)}${shop.name}${shop.area ? html` <small>· ${shop.area}</small>` : ''}</p>` : ''}${pages[step]()}`}</div>
      <div class="visit-footer"><p class="visit-error" role="alert" ${error ? '' : raw('hidden')}>${error}</p><div>${done ? html`<button class="visit-primary" type="button" data-act="close">확인</button>`
        : html`${step > (shops.length === 1 ? 1 : 0) ? html`<button type="button" data-act="back">이전</button>` : ''}<button class="visit-primary" type="button" data-act="next" ${off(!can())}>${sending ? '보내는 중…' : step === 2 ? '예약 요청 보내기' : '다음'}</button>`}</div></div></div>`);
  }
  const s = sheet(`${WORK[kind]} 예약`, draw, async (e, { redraw, close }) => {
    const a = e.target.closest('[data-act]')?.dataset.act; if (!a) return;
    const [k, v] = [a.slice(0, a.indexOf(':') >>> 0), a.slice(a.indexOf(':') + 1)];
    const ni = $('input[name="note"]', s.d); if (ni) note = ni.value.trim();
    if (a === 'close') return close();
    if (a === 'agree') { agree = !agree; return redraw(); }
    if (a === 'terms') { terms = !terms; return redraw(); }
    if (a === 'back') { step--; error = ''; return redraw(); }
    if (k === 'shop') { if (shop?.id !== v) { date = ''; time = ''; } shop = shops.find(x => x.id === v); step = 1; return redraw(); }
    if (k === 'month') { month = monthOffset(month, +v); return redraw(); }
    if (k === 'date') { date = v; time = ''; return redraw(); }
    if (k === 'time') { time = v; return redraw(); }
    if (a !== 'next' || !can()) return;
    if (step < 2) { step++; return redraw(); }
    sending = true; error = ''; redraw();
    try { await send({ kind, shopId: shop.id, shopName: shop.name, date, time, itemId: item?.id, itemName: item?.name, note, consent: SHOP_CONSENT }); done = true; }
    catch (x) { console.error(x); error = '보내지 못했습니다. 잠시 후 다시 시도해 주세요.'; }
    sending = false; redraw();
  });
  s.d.classList.add('visit-sheet', 'sb-sheet');
  return s;
}
