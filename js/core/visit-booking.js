import { $, html, raw, set, uid } from './util.js';
import { CONSENT, fullName } from './model.js';
import { createLead } from './public-api.js';
import { bookingDays, bookingTimes, dayLabel, getBooking, getTaken, seoulToday, weekday } from './suite-api.js';
import { sid, src, track, trackOnce } from './track.js';

const DAYS = '일월화수목금토';
const FLEX = '시간 협의';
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

export function visitBooking(root, { v, media, contact, summary, close, fixture }) {
  const takenFor = fixture ? async () => [] : getTaken;
  const name = fullName(v), registeredPhoto = media.find(m => m.actual) || (fixture ? media[0] : null), photo = registeredPhoto?.s || registeredPhoto?.m;
  const started = Date.now();
  let step = 0, month = '', booking, settings = 'loading', date = '', time = '', slots = [], times = 'idle';
  let customer = '', phone = '', message = '', consent = false, website = '', kind = '실차 확인';
  let error = '', sending = false, sentId, request = 0;
  const today = seoulToday();
  let operatingDays = new Set();
  const dateAllowed = day => booking?.on ? day >= seoulToday() && operatingDays.has(day) : day > seoulToday();
  const schedule = () => `${dayLabel(date)} · ${time}`;
  const contactValid = () => customer.trim() && /^01\d{8,9}$/.test(phone);
  const scheduleValid = () => settings === 'ready' && dateAllowed(date) && times === 'ready' && (time === FLEX || slots.some(s => s.label === time && !s.blocked));
  const canAdvance = () => !sending && [scheduleValid, contactValid, () => scheduleValid() && contactValid() && consent][step]?.();
  const vehicle = () => html`<div class="visit-car">${photo ? html`<img src="${photo}" alt="" width="84" height="54">` : ''}<b>${[v.year && `${v.year}년`, name].filter(Boolean).join(' · ')}</b></div>`;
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

  function dateStep() {
    if (settings === 'loading') return html`<p role="status">방문 가능 일정을 확인하는 중입니다.</p>`;
    if (settings === 'error') return html`<p role="alert">운영 일정을 불러오지 못했습니다.</p>${button('다시 시도', 'settings')}${contact}`;
    return html`${month ? calendar() : html`<div class="visit-days" role="group" aria-label="가까운 방문 날짜">${Array.from({ length: 5 }, (_, i) => {
      const day = offset(today, i);
      return html`<button type="button" data-act="date:${day}" aria-label="${dayLabel(day)}${i < 2 ? i === 0 ? ' 오늘' : ' 내일' : ''}" aria-pressed="${date === day}" ${disabled(!dateAllowed(day))}><small>${i === 0 ? '오늘' : i === 1 ? '내일' : `${DAYS[weekday(day)]}요일`}</small><b>${Number(day.slice(-2))}일</b>${i < 2 ? html`<small>${DAYS[weekday(day)]}요일</small>` : ''}</button>`;
    })}</div>`}<div class="visit-line"><span>${date ? dayLabel(date) : ''}</span><button type="button" data-act="calendar" aria-expanded="${!!month}">${month ? '달력 닫기' : '전체 달력'}</button></div>
    ${date && !month ? html`${times === 'loading' ? html`<p role="status">시간을 확인하는 중입니다.</p>` : times === 'error' ? html`<p role="alert">시간을 불러오지 못했습니다.</p>${button('다시 시도', `date:${date}`)}` : html`<div class="visit-times" role="group" aria-label="방문 시간">${slots.map(s => button(s.label, `time:${s.label}`, s.blocked, time === s.label))}${button(FLEX, `time:${FLEX}`, false, time === FLEX)}</div>`}
    ${booking?.on && booking.testDrive ? html`<label class="visit-check"><input type="checkbox" name="testDrive" ${kind === '시승 요청' ? raw('checked') : ''}> 시승 요청</label>` : ''}` : ''}<p>예약 요청 후 확인 전화를 드립니다.</p>`;
  }

  const contactStep = () => html`<div class="visit-line"><b>${schedule()}</b><button type="button" data-act="step:0">변경</button></div>
    <label>이름 <input name="name" autocomplete="name" maxlength="40" value="${customer}" required></label>
    <label>휴대전화 번호 <input name="phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="010-0000-0000" value="${formatPhone(phone)}" required></label>
    <label>추가 요청사항 <small>(선택)</small><textarea name="message" maxlength="1000" rows="1">${message}</textarea></label>`;

  const confirmStep = () => html`<dl class="visit-summary">
    <div><dt>방문 차량</dt><dd>${name}</dd><button type="button" data-act="close">차량 상세</button></div>
    <div><dt>일정</dt><dd>${schedule()}${kind === '시승 요청' ? ' · 시승 요청' : ''}</dd><button type="button" data-act="step:0">수정<span class="sr"> 일정</span></button></div>
    <div><dt>이름</dt><dd>${customer.trim()}</dd><button type="button" data-act="step:1">수정<span class="sr"> 이름</span></button></div>
    <div><dt>연락처</dt><dd>${formatPhone(phone)}</dd><button type="button" data-act="step:1">수정<span class="sr"> 연락처</span></button></div></dl>
    <label class="visit-check"><input type="checkbox" name="consent" ${consent ? raw('checked') : ''} required> 개인정보 수집·이용 동의 (필수)</label>
    <details><summary>개인정보 수집·이용 내용 보기</summary><dl><dt>수집 항목</dt><dd>${CONSENT.items}</dd><dt>이용 목적</dt><dd>${CONSENT.purpose}</dd><dt>보유 기간</dt><dd>${CONSENT.keep}</dd></dl><p>${CONSENT.deny}</p></details>
    <div class="visit-alternative" ${consent ? raw('hidden') : ''}>${contact}</div>`;

  function draw(focus = '') {
    const done = step === 3;
    set(root, html`<div class="visit-flow">${vehicle()}
      ${done ? '' : html`<div class="visit-progress" role="progressbar" aria-label="예약 진행" aria-valuemin="0" aria-valuemax="3" aria-valuenow="${step + 1}">${title.map((_, i) => html`<i class="${i <= step ? 'is-active' : ''}"></i>`)}</div>`}
      <div class="visit-content">${done ? html`<div class="visit-done" role="status"><span aria-hidden="true">✓</span><h3 tabindex="-1">방문예약 요청 완료</h3><p>소중한 시간을 내주셔서 감사합니다. 예약 확인을 위해 연락드리겠습니다.</p><b>${schedule()}</b><p>예약 확인 대기 중</p></div>` : html`<h3 tabindex="-1">${title[step]}</h3>${[dateStep, contactStep, confirmStep][step]()}<input class="hp visit-hp" name="website" autocomplete="off" tabindex="-1" aria-hidden="true" value="${website}">`}</div>
      <div class="visit-footer"><p class="visit-error" role="alert" ${error ? '' : raw('hidden')}>${error}</p><div>${done ? html`<button class="visit-primary" type="button" data-act="close">차량 상세로 돌아가기</button>` : html`${step ? html`<button type="button" data-act="step:${step - 1}">이전</button>` : ''}<button class="visit-primary" type="button" data-act="next" ${disabled(!canAdvance())}>${sending ? '보내는 중…' : step === 2 ? '방문 예약 요청' : '다음'}</button>`}</div></div></div>`);
    if (focus) ($(focus, root) || $('h3', root))?.focus({ preventScroll: true });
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
    date = day; time = ''; month = ''; times = 'loading';
    draw(`[data-act="date:${day}"]`);
    try {
      const taken = booking?.on ? await takenFor(day) : [];
      if (request !== version) return;
      const now = seoulTime();
      slots = (booking?.on ? bookingTimes(booking) : ['오전', '점심', '오후', '저녁']).map(label => ({ label, blocked: taken.includes(label) || (booking?.on && day === seoulToday() && label <= now) }));
      times = 'ready';
    } catch { if (request === version) times = 'error'; }
    if (request === version && step === 0 && !month) draw(`[data-act="date:${day}"]`);
  }

  async function submit() {
    if (!canAdvance()) return;
    if (website || Date.now() - started < 1500) { error = '잠시 후 다시 시도해 주세요.'; return draw('h3'); }
    sending = true; error = ''; draw('h3');
    try {
      const timed = booking?.on && time !== FLEX;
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
      if (!fixture) await createLead(sentId ??= uid(20), { type: 'visit', name: customer.trim(), phone, message: message.trim(), detail, consent: true, consentVer: CONSENT.ver, sid, src, vehicleId: v.id, vehicleName: name.slice(0, 80) });
      step = 3;
      track('lead', { page: 'visit', v: v.id });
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
  root.addEventListener('click', () => trackOnce('form', 'visit', { page: 'visit', v: v.id }), { once: true });
  root.addEventListener('click', e => {
    const action = e.target.closest('[data-act]')?.dataset.act;
    if (!action || sending) return;
    const colon = action.indexOf(':'), key = colon < 0 ? action : action.slice(0, colon), value = action.slice(colon + 1);
    if (key === 'close') return close();
    if (key === 'settings') return loadSettings();
    if (key === 'date') return selectDate(value);
    if (key === 'calendar') { month = month ? '' : (date || today).slice(0, 7); return draw('[data-act="calendar"]'); }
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
