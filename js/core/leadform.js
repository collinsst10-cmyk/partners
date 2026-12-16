// 상담·판매·방문·희망 매물 접수 양식. 관리자가 온라인 접수를 켜기 전에는 전화와 카카오톡만 안내한다.
import { leadSteps } from './leadsteps.js';
import { pickSelects } from './picksheet.js';
import { $, html, set, uid, toast } from './util.js';
import { configured } from './firebase.js';
import * as api from './public-api.js';
import { TESLA, CONSENT } from './model.js';
import { ctaButtons, noContact } from './site.js';
import { sid, src, track, trackOnce } from './track.js';
import * as S from './suite-api.js';

const opt = (list, first) => html`${first != null ? html`<option value="">${first}</option>` : ''}${list.map(x => html`<option>${x}</option>`)}`;
const MODELS = Object.keys(TESLA), CAR_TOPICS = ['avail', 'see', 'battery', 'photo'];
const years = () => { const n = new Date().getFullYear(); return Array.from({ length: n - 2015 }, (_, i) => n - i); };
const F = (label, inner, req) => html`<label class="fld"><span>${label}${req ? html`<i>필수</i>` : ''}</span>${inner}</label>`;
const car = () => html`${F('모델', html`<select name="model" required>${opt(MODELS, '선택')}</select>`, 1)}${F('세부 등급', html`<select name="trim">${opt([], '모델을 먼저 선택')}</select>`)}`;
const iso = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
const PARTS = {
  // 차량 없이 들어오면 특정 차량에 대한 질문은 빼고, 고르지 않아도 되게 한다
  buy: o => html`${F('문의 유형 (선택)', html`<select name="topic">${o.vehicle ? '' : html`<option value="">고르지 않아도 됩니다</option>`}${S.TOPICS.filter(([k]) => o.vehicle || !CAR_TOPICS.includes(k)).map(([k, l]) => html`<option ${k === o.topic ? html`selected` : ''}>${l}</option>`)}</select>`)}`,
  intent: () => html`<fieldset class="fld fld--w picks"><legend>어떤 도움이 필요하세요? <i>필수</i></legend>${S.INTENTS.map(([k, l], i) => html`<label><input type="radio" name="topic" value="${l}" ${i ? '' : html`checked`}><span>${l}</span></label>`)}</fieldset><p class="fld--w picks__n">계약이나 결제가 아닙니다. 담당 딜러가 확인하고 연락드립니다.</p>`,
  sell: () => html`${car()}${F('연식', html`<select name="year" required>${opt(years(), '선택')}</select>`, 1)}${F('주행거리(km)', html`<input name="km" inputmode="numeric" maxlength="9" placeholder="예: 42000" required>`, 1)}${F('사고 이력', html`<select name="accident">${opt(['사고 없음', '단순 교환', '사고 있음', '잘 모름'], '선택')}</select>`)}${F('희망 가격(만원)', html`<input name="price" inputmode="numeric" maxlength="6" placeholder="선택 입력">`)}
    <div class="fld fld--w"><span>차량 사진 (최대 6장)</span><label class="btn btn--line">사진 선택<input type="file" name="photos" accept="image/*" multiple class="sr"></label><div class="pics" id="pics"></div><small>외관 4면, 실내, 계기 화면이 있으면 견적이 정확해집니다. 촬영 위치 정보는 지우고 올립니다.</small></div>`,
  visit: o => o.booking?.on ? html`<fieldset class="fld fld--w picks picks--h"><legend>방문 목적 <i>필수</i></legend>${['실차 확인', ...(o.booking.testDrive ? ['시승 요청'] : [])].map((l, i) => html`<label><input type="radio" name="kind" value="${l}" ${i ? '' : html`checked`}><span>${l}</span></label>`)}</fieldset><div class="fld fld--w"><span>날짜 <i>필수</i></span><div class="bdays" id="bdays" role="radiogroup" aria-label="방문 날짜"></div></div><div class="fld fld--w"><span>시간 <i>필수</i></span><div class="btimes" id="btimes" role="radiogroup" aria-label="방문 시간"><p class="muted">날짜를 먼저 선택해 주세요.</p></div></div><input type="hidden" name="visitDate"><input type="hidden" name="visitTime">` : html`${F('방문 희망일', html`<input type="date" name="visitDate" min="${iso(new Date(Date.now() + 864e5))}" required>`, 1)}${F('희망 시간', html`<select name="visitTime" required>${opt(['오전', '점심', '오후', '저녁'], '선택')}</select>`, 1)}`,
  want: () => html`${car()}${F('예산', html`<select name="budget">${opt(['3,000만원 이하', '4,000만원 이하', '5,000만원 이하', '6,000만원 이하', '8,000만원 이하', '1억원 이하', '상관없음'], '선택')}</select>`)}${F('연식', html`<select name="year">${opt(years().slice(0, 8).map(y => `${y}년 이후`), '상관없음')}</select>`)}${F('주행거리', html`<select name="km">${opt(['2만 km 이하', '5만 km 이하', '8만 km 이하'], '상관없음')}</select>`)}${F('선호 색상', html`<input name="color" maxlength="40" placeholder="선택 입력">`)}${F('주요 옵션', html`<input name="options" maxlength="120" placeholder="예: FSD, 견인 고리">`)}${F('구매 예정 시기', html`<select name="timing">${opt(['바로', '1개월 이내', '3개월 이내', '6개월 이내', '천천히'], '선택')}</select>`)}`,
};
const GO = { intent: '구매 의사 전달', buy: '상담 신청', sell: '매입 견적 요청', visit: '방문 예약 요청', want: '희망 매물 등록' };
const DONE = { intent: '구매 의사를 전달했습니다', buy: '상담을 접수했습니다', sell: '판매 상담을 접수했습니다', visit: '방문 예약을 요청했습니다', want: '희망 매물을 등록했습니다' };
const NEXT = { intent: '아직 계약이 체결된 것은 아닙니다. 담당 딜러가 조건과 절차를 확인해 연락드리겠습니다.', buy: '남겨주신 번호로 연락드리겠습니다.', sell: '차량 정보를 확인한 뒤 연락드리겠습니다. 최종 매입 가격은 실차 확인 후 정해집니다.', visit: '아직 확정된 예약이 아닙니다. 일정을 확인한 뒤 연락드려 확정합니다.', want: '조건에 맞는 차량이 들어오면 남겨주신 번호로 연락드리겠습니다.' };
const DETAIL = ['model', 'trim', 'year', 'km', 'budget', 'price', 'accident', 'visitDate', 'visitTime', 'topic', 'kind', 'timing', 'color', 'options', 'purpose'];

export async function shrink(file) {
  const i = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(i.width, i.height)), c = document.createElement('canvas');
  c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
  return new Promise((r, j) => c.toBlob(b => b ? r(b) : j(new Error()), 'image/jpeg', .82));
}

// 차량 상세 아래 창(상담하기·바로구매)용 한 화면 양식: 단계·카드 없이 고르기 → 이름·번호 → 동의 → 보내기
const SHORT = { avail: '판매 여부', see: '실차 보기', battery: '배터리', photo: '사진·영상', cost: '구매 비용', loan: '할부 조건', other: '다른 차량', etc: '기타', buy: '구매 희망', terms: '가격·조건 협의', process: '계약 절차', trade: '대차 포함' };
// 상담 양식 궁금한 점은 4×2: 목록에 없는 질문은 '기타'(고르면 아래 칸에 직접 적기, 필수)
const ETC = ['etc', '기타 문의'];
// 맞춤 차량 찾기 '조건 맡기기'(v4.14): 고른 조건은 숨은 칸으로 그대로 보내고, 고객은 이름·번호·동의만
const wantForm = o => html`<form class="lead lead--c" novalidate>${Object.entries(o.fields || {}).filter(([, v]) => v).map(([k, v]) => html`<input type="hidden" name="${k}" value="${v}">`)}
    <div class="lc__row"><input name="name" maxlength="40" autocomplete="name" placeholder="이름" aria-label="이름" required><input name="phone" type="tel" inputmode="tel" maxlength="16" autocomplete="tel" placeholder="휴대폰 번호" aria-label="휴대폰 번호" required></div>
    <textarea name="message" rows="1" maxlength="1000" placeholder="더 바라는 점 (선택) 예: 흰색, FSD" aria-label="더 바라는 점"></textarea>
    <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
    <div class="lc__ok"><label><input type="checkbox" name="consent" required><span>개인정보 수집·이용 동의 <i>필수</i></span></label><button type="button" data-cv aria-expanded="false">내용 보기</button></div>
    <div class="lc__cv" hidden><dl><div><dt>수집 항목</dt><dd>${CONSENT.items}</dd></div><div><dt>이용 목적</dt><dd>${CONSENT.purpose}</dd></div><div><dt>보유 기간</dt><dd>${CONSENT.keep}</dd></div></dl><p>${CONSENT.deny}</p></div>
    <p class="lead__err" role="alert"></p>
    <button class="btn btn--line lead__go">대표에게 조건 맡기기</button></form>`;
const compactForm = (type, o) => {
  if (type === 'want') return wantForm(o);
  const list = type === 'intent' ? S.INTENTS : [...S.TOPICS.filter(([k]) => SHORT[k] && !['buy'].includes(k)), ETC], on = list.find(([, l]) => l === o.topic)?.[1] || list[0][1];
  return html`<form class="lead lead--c" novalidate>
    <fieldset class="lc__pick lc__pick--${list.length}"><legend>${type === 'intent' ? '어떤 도움이 필요하세요?' : '무엇이 궁금하세요?'}</legend>${list.map(([k, l]) => html`<label><input type="radio" name="topic" value="${l}" ${l === on ? html`checked` : ''}><span>${SHORT[k]}</span></label>`)}</fieldset>
    <div class="lc__row"><input name="name" maxlength="40" autocomplete="name" placeholder="이름" aria-label="이름" required><input name="phone" type="tel" inputmode="tel" maxlength="16" autocomplete="tel" placeholder="휴대폰 번호" aria-label="휴대폰 번호" required></div>
    <textarea name="message" rows="2" maxlength="1000" placeholder="${type === 'intent' ? '요청 사항 (선택)' : '더 궁금한 점 (선택)'}" aria-label="문의 내용"></textarea>
    <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
    <div class="lc__ok"><label><input type="checkbox" name="consent" required><span>개인정보 수집·이용 동의 <i>필수</i></span></label><button type="button" data-cv aria-expanded="false">내용 보기</button></div>
    <div class="lc__cv" hidden><dl><div><dt>수집 항목</dt><dd>${CONSENT.items}</dd></div><div><dt>이용 목적</dt><dd>${CONSENT.purpose}</dd></div><div><dt>보유 기간</dt><dd>${CONSENT.keep}</dd></div></dl><p>${CONSENT.deny}</p></div>
    <p class="lead__err" role="alert"></p>
    <button class="btn btn--red lead__go">${type === 'intent' ? '구매 신청' : GO[type]}</button></form>`;
};

export function leadForm(root, type, { home, dealer, vehicle: vehicleIn, booking, topic, prefill = {}, extra: extraIn = null, onDone = null, fixture = null, compact = false, fields = null }) {
  if ((!configured && !fixture) || home.formsOpen !== true) {
    // 아래 창에서는 전화·카카오톡 버튼이 이미 위에 있다
    if (compact) return set(root, '');
    return set(root, noContact(dealer, home) ? html`<p class="empty"><b>상담 준비 중입니다</b>연락처가 등록되면 이곳에서 안내합니다.</p>`
      : html`<div class="formoff"><p>${type === 'sell' ? '모델, 연식, 주행거리와 차량 사진을 보내주시면 담당자가 직접 안내해 드립니다.' : type === 'want' ? `원하시는 차량${prefill.model && TESLA[prefill.model] ? `(${prefill.model})` : ''}과 예산을 알려주시면 맞는 차량이 들어올 때 연락드립니다.` : '원하시는 내용을 남겨주시면 담당자가 직접 답변합니다.'}</p><div class="ctas">${ctaButtons(dealer, home)}</div></div>`);
  }
  const vehicle = typeof vehicleIn === 'function' ? vehicleIn() : vehicleIn;
  let photos = [], sentId = null;
  if (compact) set(root, compactForm(type, { topic, fields }));
  else set(root, html`<form class="lead" novalidate>
    ${vehicle ? html`<p class="lead__car">문의 차량 <b>${vehicle.name}</b></p>` : ''}
    <div class="lead__grid">${PARTS[type]({ booking, topic, vehicle })}${F('이름', html`<input name="name" maxlength="40" autocomplete="name" required>`, 1)}${F('연락처', html`<input name="phone" type="tel" inputmode="tel" maxlength="16" autocomplete="tel" placeholder="010-0000-0000" required>`, 1)}
    <label class="fld fld--w"><span>${type === 'sell' ? '차량 상태와 요청 사항' : '문의 내용'}</span><textarea name="message" rows="4" maxlength="1000"></textarea></label></div>
    <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
    <div class="consent"><label><input type="checkbox" name="consent" required><span>개인정보 수집·이용에 동의합니다 <i>필수</i></span></label>
      <dl><div><dt>수집 항목</dt><dd>${CONSENT.items}</dd></div><div><dt>이용 목적</dt><dd>${CONSENT.purpose}</dd></div><div><dt>보유 기간</dt><dd>${CONSENT.keep}</dd></div></dl><p>${CONSENT.deny}</p></div>
    <p class="lead__err" role="alert"></p>
    <button class="btn btn--red lead__go">${GO[type]}</button></form>`);
  const f = $('form', root), err = $('.lead__err', root), t0 = Date.now();
  pickSelects(f);
  // 기타: 아래 칸을 필수로 바꾸고 바로 적게 한다
  if (compact && f.message) f.addEventListener('change', e => { if (e.target.name !== 'topic') return; const etc = e.target.value === ETC[1]; f.message.required = etc; f.message.placeholder = etc ? '궁금한 점을 적어 주세요 (필수)' : type === 'intent' ? '요청 사항 (선택)' : '더 궁금한 점 (선택)'; if (etc) f.message.focus(); });
  if (compact) $('[data-cv]', f).onclick = e => { const v = $('.lc__cv', f), o = v.hidden; v.hidden = !o; e.currentTarget.setAttribute('aria-expanded', o); e.currentTarget.textContent = o ? '접기' : '내용 보기'; };
  else leadSteps(f, type);
  f.addEventListener('focusin', () => trackOnce('form', type, { page: type, v: (typeof vehicle === 'function' ? vehicle() : vehicle)?.id }), { once: true });
  f.model?.addEventListener('change', () => set(f.trim, opt(TESLA[f.model.value] || [], '선택')));
  if (prefill.model && f.model && f.trim) { f.model.value = prefill.model; set(f.trim, opt(TESLA[f.model.value] || [], '선택')); if (prefill.trim) f.trim.value = prefill.trim; }
  // 맞춤 차량 찾기에서 고른 예산(만원)을 희망 매물 양식에 그대로 넣는다(목록에 없는 금액은 칸을 더한다)
  const bud = +String(prefill.budget || '').replace(/\D/g, '');
  if (f.budget?.options && bud >= 500 && bud <= 50000) { const t = `${bud.toLocaleString('ko-KR')}만원 이하`; if (![...f.budget.options].some(o => o.value === t)) f.budget.add(new Option(t), [...f.budget.options].find(o => { const n = +o.value.replace(/\D/g, ''); return n && (o.value.includes('억') ? n * 1e4 : n) > bud; }) || null); f.budget.value = t; }
  if (type === 'visit' && booking?.on) bookPicker(f, root, booking);
  const drawPics = () => set($('#pics', root), html`${photos.map((p, i) => html`<button type="button" data-rm="${i}" aria-label="사진 ${i + 1} 지우기"><img src="${p.url}" alt=""><span>✕</span></button>`)}`);
  if (f.photos) {
    f.photos.onchange = async () => {
      const fs = [...f.photos.files]; f.photos.value = '';
      for (const x of fs) {
        if (photos.length >= 6) { toast('사진은 6장까지 올릴 수 있습니다'); break; }
        try { const b = await shrink(x); photos.push({ blob: b, url: URL.createObjectURL(b) }); } catch { toast('열 수 없는 사진 형식입니다. JPG로 올려 주세요.', 'bad'); }
      }
      drawPics();
    };
    $('#pics', root).onclick = e => { const b = e.target.closest('[data-rm]'); if (b) { photos.splice(+b.dataset.rm, 1); drawPics(); } };
  }
  f.onsubmit = async e => {
    e.preventDefault(); err.textContent = '';
    // 관심차량 묻기처럼 보내기 직전에 차량이 바뀌는 창은 함수로 넘긴다
    const vehicle = typeof vehicleIn === 'function' ? vehicleIn() : vehicleIn, extra = typeof extraIn === 'function' ? extraIn() : extraIn;
    const bad = (el, m) => { err.textContent = m; el?.focus(); };
    if (f.website.value || Date.now() - t0 < 1500) return bad(null, '잠시 후 다시 시도해 주세요.');
    const miss = [...f.elements].find(x => x.required && x.type !== 'checkbox' && !x.value.trim());
    if (miss) return bad(miss, `필수 항목을 입력해 주세요: ${miss.getAttribute('aria-label') || miss.closest('.fld')?.querySelector('span')?.firstChild?.textContent || ''}`);
    const phone = f.phone.value.replace(/\D/g, ''); if (!/^0\d{8,11}$/.test(phone)) return bad(f.phone, '연락처를 확인해 주세요.');
    if (type === 'visit' && booking?.on) { if (!f.visitDate.value || !f.visitTime.value) return bad(null, '방문 날짜와 시간을 선택해 주세요.'); }
    else if (f.visitDate && f.visitDate.value < f.visitDate.min) return bad(f.visitDate, '내일 이후 날짜를 선택해 주세요.');
    if (!f.consent.checked) return bad(f.consent, '개인정보 수집·이용 동의가 필요합니다.');
    const detail = {};
    for (const k of DETAIL) { const v = f.elements[k]?.value?.trim(); if (v) detail[k] = type === 'sell' && ['km', 'price'].includes(k) ? v.replace(/\D/g, '') : v; }
    if (photos.length) detail.photos = String(photos.length);
    if (prefill.purpose) detail.purpose = prefill.purpose;
    if (type === 'intent') detail.kind = '구매 의사';
    if (extra) for (const k of ['purpose', 'summary']) if (extra[k]) detail[k] = String(extra[k]).slice(0, k === 'summary' ? 500 : 60);
    // 다시 보내도 같은 번호를 써서 중복 접수를 막는다
    const id = sentId ??= uid(20), lead = { type: type === 'intent' ? 'buy' : type, name: f.name.value.trim(), phone, message: f.message.value.trim(), detail, consent: true, consentVer: CONSENT.ver, sid, src };
    if (vehicle) { lead.vehicleId = vehicle.id; lead.vehicleName = vehicle.name.slice(0, 80); }
    const b = $('.lead__go', root); b.disabled = true; b.textContent = '보내는 중';
    try {
      if (!fixture) { await api.createLead(id, lead); track('lead', { page: type, v: vehicle?.id }); if (type === 'intent') track('intent', { page: type, v: vehicle?.id }); onDone?.(id); }
      let failed = 0;
      for (let i = 0; !fixture && i < photos.length; i++) { b.textContent = `사진 보내는 중 ${i + 1}/${photos.length}`; try { await api.uploadLeadPhoto(id, i, photos[i].blob); } catch (x) { console.error(x); failed++; } }
      set(root, html`<div class="done" role="status" tabindex="-1"><h2>${DONE[type]}</h2><dl class="rows done__d"><div><dt>신청 번호</dt><dd>${S.leadNo(id)}</dd></div>${vehicle ? html`<div><dt>관심 차량</dt><dd>${vehicle.name}</dd></div>` : ''}${detail.topic ? html`<div><dt>신청 내용</dt><dd>${detail.topic}</dd></div>` : ''}${detail.visitDate ? html`<div><dt>희망 일정</dt><dd>${[detail.kind, detail.visitDate, detail.visitTime].filter(Boolean).join(' ')}</dd></div>` : ''}<div><dt>상태</dt><dd>${type === 'visit' ? '예약 요청 접수 (확정 전)' : '접수됨'}</dd></div></dl><p>${NEXT[type]}</p>${failed ? html`<p class="warn">사진 ${failed}장은 전송하지 못했습니다. 연락드릴 때 다시 요청하겠습니다.</p>` : ''}<div class="ctas">${ctaButtons(dealer, home, ['전화하기', '카카오톡 하기'])}</div></div>`);
      $('.done', root).focus(); if (!root.closest('dialog')) root.scrollIntoView({ block: 'center' });
    } catch (x) { console.error(x); if (x.code === 'permission-denied' && b.dataset.tried) { b.disabled = true; b.textContent = '확인 필요'; return bad(null, '이미 접수되었을 수 있습니다. 전화나 카카오톡으로 확인해 주세요.'); } b.dataset.tried = 1; b.disabled = false; b.textContent = GO[type]; bad(null, '접수하지 못했습니다. 인터넷 연결을 확인하시거나 전화로 문의해 주세요.'); }
  };
}

/* 예약 시간 선택: 관리자가 정한 운영 시간에서 이미 확정된 시각을 뺀다 */
function bookPicker(f, root, b) {
  const days = S.bookingDays(b), times = S.bookingTimes(b), D = $('#bdays', root), T = $('#btimes', root);
  const draw = () => set(D, days.length ? html`${days.map(d => html`<button type="button" role="radio" aria-checked="${f.visitDate.value === d}" data-d="${d}">${S.dayLabel(d)}</button>`)}` : html`<p class="muted">예약할 수 있는 날짜가 없습니다. 전화나 카카오톡으로 문의해 주세요.</p>`);
  D.onclick = async e => {
    const x = e.target.closest('[data-d]'); if (!x) return;
    f.visitDate.value = x.dataset.d; f.visitTime.value = ''; const at = D.scrollLeft; draw(); D.scrollLeft = at; $(`[data-d="${x.dataset.d}"]`, D).focus({ preventScroll: true });
    set(T, html`<p class="muted">시간을 확인하는 중입니다</p>`);
    let taken; try { taken = await S.getTaken(x.dataset.d); } catch { return set(T, html`<p class="muted">시간을 불러오지 못했습니다. 날짜를 다시 눌러 주세요.</p>`); }
    if (f.visitDate.value !== x.dataset.d) return;
    const free = times.filter(t => !taken.includes(t));
    set(T, free.length ? html`${free.map(t => html`<button type="button" role="radio" aria-checked="false" data-tm="${t}">${t}</button>`)}` : html`<p class="muted">이 날은 예약이 모두 찼습니다. 다른 날짜를 선택해 주세요.</p>`);
  };
  T.onclick = e => { const x = e.target.closest('[data-tm]'); if (!x) return; f.visitTime.value = x.dataset.tm; [...T.children].forEach(y => y.setAttribute('aria-checked', y === x)); };
  draw();
}
