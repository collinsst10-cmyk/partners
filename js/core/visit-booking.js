import { $, html, raw, set, uid } from './util.js';
import { CONSENT, fullName } from './model.js';
import { createLead } from './public-api.js';
import { bookingDays, bookingTimes, dayLabel, getBooking, getTaken, holdSlot, seoulToday, weekday } from './suite-api.js';
import { sid, src, track, trackOnce } from './track.js';

const DAYS = '일월화수목금토';
const FLEX = '시간 협의';
// 예약 설정이 꺼져 있어도 1시간 단위 희망 시간을 받는다(관리자 기본 운영 시간과 같음)
const FALLBACK = { from: '10:00', to: '19:00', step: 60 };
const offset = (day, days) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10);
const monthOffset = (month, delta) => {
  const [year, index] = month.split('-').map(Number);
  return new Date(Date.UTC(year, index - 1 + delta, 1)).toISOString().slice(0, 7);
};
const digits = phone => phone.replace(/\D/g, '').slice(0, 11);
const formatPhone = phone => {
  const middle = phone.length === 10 ? 6 : 7;
  return [phone.slice(0, 3), phone.slice(3, middle), phone.slice(middle)].filter(Boolean).join('-');
};
const seoulTime = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(11, 16);
const disabled = when => when ? raw('disabled') : '';
const title = ['언제 방문하시겠어요?', '연락처를 알려주세요.', '예약 내용을 확인해 주세요.'];

export function visitBooking(root, { v, media, contact, summary, close, fixture, consult }) {
  const takenFor = fixture ? async () => [] : getTaken;
  const name = v ? fullName(v) : '', vid = v?.id, registeredPhoto = media.find(m => m.actual) || (fixture ? media[0] : null), photo = registeredPhoto?.s || registeredPhoto?.m, bigPhoto = registeredPhoto?.m || registeredPhoto?.l || photo;
  const started = Date.now();
  let step = 0, month = seoulToday().slice(0, 7), booking, settings = 'loading', date = '', time = '', slots = [], times = 'idle';
  let customer = '', phone = '', message = '', consent = false, website = '', kind = '실차 확인';
  let error = '', sending = false, sentId, request = 0;
  const today = seoulToday();
  let operatingDays = new Set(), revealed = '', shown = 0;
  const dateAllowed = day => booking?.on ? day >= seoulToday() && operatingDays.has(day) : day > seoulToday();
  const schedule = () => `${dayLabel(date)} · ${time}`;
  const contactValid = () => customer.trim() && /^01\d{8,9}$/.test(phone);
  const scheduleValid = () => settings === 'ready' && dateAllowed(date) && times === 'ready' && (time === FLEX || slots.some(s => s.label === time && !s.blocked));
  const canAdvance = () => !sending && [scheduleValid, contactValid, () => scheduleValid() && contactValid() && consent][step]?.();
  const vehicle = () => !v ? '' : html`<div class="visit-car">${photo ? html`<img src="${photo}" alt="" width="84" height="54">` : ''}<b>${[v.year && `${v.year}년`, name].filter(Boolean).join(' · ')}</b></div>`;
  const button = (label, action, off = false, active = false) => html`<button type="button" data-act="${action}" aria-pressed="${active}" ${disabled(off)}>${label}</button>`;

  function calendar() {
    const first = `${month}-01`, next = monthOffset(month, 1), count = Number(offset(`${next}-01`, -1).slice(-2));
    const max = offset(today, booking?.horizon || 21).slice(0, 7);
    return html`<div class="visit-month"><button type="button" data-act="month:-1" aria-label="이전 달" ${disabled(month <= today.slice(0, 7))}>‹</button><b>${month.replace('-', '년 ')}월</b><button type="button" data-act="month:1" aria-label="다음 달" ${disabled(booking?.on && month >= max)}>›</button></div>
      <div class="visit-calendar" role="group" aria-label="방문 날짜">${[...DAYS].map(d => html`<span>${d}</span>`)}${Array.from({ length: weekday(first) }, () => html`<span></span>`)}${Array.from({ length: count }, (_, i) => {
        const day = offset(first, i);
        return html`<button type="button" data-act="date:${day}" aria-label="${dayLabel(day)}" aria-pressed="${day === date}" ${disabled(!dateAllowed(day))}>${i + 1}</button>`;
      })}</div>`;
  }

  // 달력 바로 아래 시간: 날짜 전에는 흐리게 보여 주고, 고르면 바로 켠다(한 화면, 스크롤 없음)
  function dateStep() {
    if (settings === 'loading') return html`<p role="status">방문 가능 일정을 확인하는 중입니다.</p>`;
    if (settings === 'error') return html`<p role="alert">운영 일정을 불러오지 못했습니다.</p>${button('다시 시도', 'settings')}${contact}`;
    if (!date) return html`${calendar()}<p class="visit-hint">날짜를 고르면 방문 시간이 나와요.</p>`;
    const fresh = revealed !== date; revealed = date;
    const ready = times === 'ready', list = ready ? slots : bookingTimes(booking?.on ? booking : FALLBACK).map(label => ({ label, blocked: true }));
    return html`${calendar()}<div class="visit-time${fresh ? ' is-new' : ''}"><div class="visit-sub"><b>${dayLabel(date)} 방문 시간</b>${booking?.on && booking.testDrive ? html`<label class="visit-check"><input type="checkbox" name="testDrive" ${kind === '시승 요청' ? raw('checked') : ''}> 시승 요청</label>` : ''}</div>${times === 'error' ? html`<p role="alert">시간을 불러오지 못했습니다. ${button('다시 시도', `date:${date}`)}</p>` : html`<div class="visit-times" role="group" aria-label="방문 시간">${list.map(s => button(s.label, `time:${s.label}`, s.blocked, time === s.label))}${button(FLEX, `time:${FLEX}`, !ready, time === FLEX)}</div>`}</div>`;
  }

  const contactStep = () => html`<div class="visit-line"><b>${schedule()}</b><button type="button" data-act="step:0">변경</button></div>
    <label>이름 <input name="name" autocomplete="name" maxlength="40" value="${customer}" required></label>
    <label>휴대전화 번호 <input name="phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="010-0000-0000" value="${formatPhone(phone)}" required></label>
    <label>추가 요청사항 <small>(선택)</small><textarea name="message" maxlength="1000" rows="1">${message}</textarea></label>`;

  const confirmStep = () => html`<dl class="visit-summary">
    ${v ? html`<div><dt>방문 차량</dt><dd>${name}</dd><button type="button" data-act="close">차량 상세</button></div>` : ''}
    <div><dt>일정</dt><dd>${schedule()}${kind === '시승 요청' ? ' · 시승 요청' : ''}</dd><button type="button" data-act="step:0">수정<span class="sr"> 일정</span></button></div>
    <div><dt>이름</dt><dd>${customer.trim()}</dd><button type="button" data-act="step:1">수정<span class="sr"> 이름</span></button></div>
    <div><dt>연락처</dt><dd>${formatPhone(phone)}</dd><button type="button" data-act="step:1">수정<span class="sr"> 연락처</span></button></div></dl>
    <p>예약 요청 후 확인 전화를 드립니다.</p>
    <label class="visit-check"><input type="checkbox" name="consent" ${consent ? raw('checked') : ''} required> 개인정보 수집·이용 동의 (필수)</label>
    <details><summary>개인정보 수집·이용 내용 보기</summary><dl><dt>수집 항목</dt><dd>${CONSENT.items}</dd><dt>이용 목적</dt><dd>${CONSENT.purpose}</dd><dt>보유 기간</dt><dd>${CONSENT.keep}</dd></dl><p>${CONSENT.deny}</p></details>
    <div class="visit-alternative" ${consent ? raw('hidden') : ''}>${contact}</div>`;

  // 요청 완료: 확정이 아님을 분명히 한다(요청 완료 → 대표 확인 → 방문 확정)
  const STEPS = [['요청 완료', '<path d="M5 12.5l4.5 4.5L19 7.5"/>'], ['대표 확인', '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'], ['방문 확정', '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M9 15.5l2 2 4-4"/>']];
  const icon = d => raw(`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`);
  const doneView = () => html`<div class="visit-done" role="status">
    <div class="vd-head"><svg class="vd-check" viewBox="0 0 56 56" width="56" height="56" aria-hidden="true"><circle cx="28" cy="28" r="26.5"/><circle cx="28" cy="28" r="21"/><path d="M19 28.5l6 6 12-13"/></svg>
      <p class="vd-eyebrow">REQUEST RECEIVED</p><h3 tabindex="-1">방문예약 요청 완료</h3><p class="vd-sub">대표가 일정을 확인한 후 연락드리겠습니다.</p></div>
    <div class="vd-card">${v && bigPhoto ? html`<div class="vd-photo"><img src="${bigPhoto}" alt=""></div>` : ''}
      <div class="vd-info">${v ? html`<b class="vd-model">${v.model || name}</b><small>${[v.trim, v.year && `${v.year}년식`].filter(Boolean).join(' · ')}</small><hr>` : ''}
        <p class="vd-when"><small>방문 희망</small><b>${schedule()}</b></p><p class="vd-state"><i></i>확인 대기 중 <small>· 아직 확정된 예약이 아니에요</small></p></div></div>
    <ol class="vd-steps" aria-label="예약 진행 단계">${STEPS.map(([t, d], i) => html`<li class="${i === 0 ? 'is-on' : ''}" aria-current="${i === 0 ? 'step' : 'false'}"><span>${icon(d)}</span><small>${t}</small></li>`)}</ol>
    ${consult ? html`<button type="button" class="vd-ask" data-act="consult"><span>${icon('<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/><path d="M20 20a3 3 0 0 1-3 2h-3"/>')}</span><b>대표에게 문의하기</b>${icon('<path d="M9 6l6 6-6 6"/>')}</button>` : ''}</div>`;

  function draw(focus = '') {
    const done = step === 3, move = shown === step ? '' : step > shown ? ' is-fwd' : ' is-back';
    shown = step;
    const old = move && $('.visit-content', root)?.cloneNode(true);
    root.closest('dialog')?.classList.toggle('is-done', done);
    set(root, html`<div class="visit-flow">${done ? '' : vehicle()}
      ${done ? '' : html`<div class="visit-progress" role="progressbar" aria-label="예약 진행" aria-valuemin="0" aria-valuemax="3" aria-valuenow="${step + 1}">${title.map((_, i) => html`<i class="${i <= step ? 'is-active' : ''}"></i>`)}</div>`}
      <div class="visit-content${step === 0 && !done ? ' is-fill' : ''}${move}">${done ? doneView() : html`<h3 tabindex="-1">${title[step]}</h3>${[dateStep, contactStep, confirmStep][step]()}<input class="hp visit-hp" name="website" autocomplete="off" tabindex="-1" aria-hidden="true" value="${website}">`}</div>
      <div class="visit-footer"><p class="visit-error" role="alert" ${error ? '' : raw('hidden')}>${error}</p><div>${done ? html`<button class="visit-primary" type="button" data-act="close">${v ? '차량 상세로 돌아가기' : '닫기'}</button>` : html`${step ? html`<button type="button" data-act="step:${step - 1}">이전</button>` : ''}<button class="visit-primary" type="button" data-act="next" ${disabled(!canAdvance())}>${sending ? '보내는 중…' : step === 2 ? '방문 예약 요청' : '다음'}</button>`}</div></div></div>`);
    if (old) slide(old, move.trim());
    if (focus) ($(focus, root) || $('h3', root))?.focus({ preventScroll: true });
  }

  // 단계 전환: 이전 화면은 밀려 나가고 새 화면이 밀려 들어온다
  function slide(old, dir) {
    const now = $('.visit-content', root);
    if (!now) return;
    old.classList.remove('is-fwd', 'is-back'); old.classList.add('visit-leave', dir); old.setAttribute('aria-hidden', 'true'); old.inert = true;
    Object.assign(old.style, { top: `${now.offsetTop}px`, height: `${now.offsetHeight}px` });
    now.after(old);
    const end = () => old.remove();
    old.addEventListener('animationend', end, { once: true }); setTimeout(end, 600);
  }

  async function loadSettings() {
    settings = 'loading'; draw();
    try {
      booking = fixture ? fixture.booking : await getBooking();
      operatingDays = new Set(booking?.on ? bookingDays(booking) : []);
      settings = 'ready';
    }
    catch { settings = 'error'; }
    draw('h3');
  }

  async function selectDate(day) {
    if (!dateAllowed(day)) return;
    const version = ++request;
    if (date !== day) time = '';
    date = day; month = day.slice(0, 7); times = 'loading';
    draw(`[data-act="date:${day}"]`);
    try {
      const taken = await takenFor(day);
      if (request !== version) return;
      const now = seoulTime();
      slots = bookingTimes(booking?.on ? booking : FALLBACK).map(label => ({ label, blocked: taken.includes(label) || (day === seoulToday() && label <= now) }));
      times = 'ready';
    } catch { if (request === version) times = 'error'; }
    if (request === version && step === 0) draw(`[data-act="date:${day}"]`);
  }

  async function submit() {
    if (!canAdvance()) return;
    if (website || Date.now() - started < 1500) { error = '잠시 후 다시 시도해 주세요.'; return draw('h3'); }
    sending = true; error = ''; draw('h3');
    try {
      const timed = time !== FLEX;
      const unavailable = timed && ((await takenFor(date)).includes(time) || (date === seoulToday() && time <= seoulTime()));
      if (!dateAllowed(date) || unavailable) {
        step = 0; time = ''; error = '선택한 일정이 마감되었습니다. 다른 일정을 선택해 주세요.';
        if (dateAllowed(date)) await selectDate(date);
        else { date = ''; times = 'idle'; }
        return;
      }
      const detail = { visitDate: date, visitTime: time };
      if (booking?.on) detail.kind = kind;
      if (summary) detail.summary = summary;
      if (!fixture) await createLead(sentId ??= uid(20), { type: 'visit', name: customer.trim(), phone, message: message.trim(), detail, consent: true, consentVer: CONSENT.ver, sid, src, ...(v ? { vehicleId: vid, vehicleName: name.slice(0, 80) } : {}) });
      if (!fixture && time !== FLEX) holdSlot(date, time).catch(() => {});
      step = 3;
      track('lead', { page: 'visit', v: vid });
    } catch (e) {
      error = e.code === 'permission-denied' && sentId ? '접수 여부를 확인하지 못했습니다. 다시 시도하거나 전화·카카오톡으로 확인해 주세요.' : '접수하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.';
    } finally { sending = false; draw('h3'); }
  }

  root.addEventListener('input', e => {
    const el = e.target;
    if (el.name === 'name') customer = el.value;
    if (el.name === 'phone') {
      const before = el.value.slice(0, el.selectionStart).replace(/\D/g, '').length;
      phone = digits(el.value); el.value = formatPhone(phone);
      let caret = 0, remaining = before;
      while (caret < el.value.length && remaining > 0) if (/\d/.test(el.value[caret++])) remaining--;
      el.setSelectionRange(caret, caret);
    }
    if (el.name === 'message') message = el.value;
    if (el.name === 'consent') { consent = el.checked; $('.visit-alternative', root).hidden = consent; }
    if (el.name === 'website') website = el.value;
    if (el.name === 'testDrive') kind = el.checked ? '시승 요청' : '실차 확인';
    const next = $('[data-act="next"]', root);
    if (next) next.disabled = !canAdvance();
  });
  root.addEventListener('click', () => trackOnce('form', 'visit', { page: 'visit', v: vid }), { once: true });
  root.addEventListener('click', e => {
    const action = e.target.closest('[data-act]')?.dataset.act;
    if (!action || sending) return;
    const colon = action.indexOf(':'), key = colon < 0 ? action : action.slice(0, colon), value = action.slice(colon + 1);
    if (key === 'close') return close();
    if (key === 'consult') { close(); return setTimeout(consult, 260); }
    if (key === 'settings') return loadSettings();
    if (key === 'date') return selectDate(value);
    if (key === 'month') { month = monthOffset(month, +value); return draw(`[data-act="${action}"]`); }
    if (key === 'time') { time = value; error = ''; return draw(`[data-act="${action}"]`); }
    if (key === 'step') { step = +value; error = ''; return draw('h3'); }
    if (key === 'next' && canAdvance()) {
      if (step === 2) return submit();
      step++; error = ''; draw('h3');
    }
  });
  loadSettings();
}
