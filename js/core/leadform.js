// 상담·판매·방문·희망 매물 접수 양식. 관리자가 온라인 접수를 켜기 전에는 전화와 카카오톡만 안내한다.
import { $, html, set, uid, toast } from './util.js';
import { configured } from './firebase.js';
import * as api from './public-api.js';
import { TESLA, CONSENT } from './model.js';
import { ctaButtons, noContact } from './site.js';
import { sid, src, track, trackOnce } from './track.js';

const opt = (list, first) => html`${first != null ? html`<option value="">${first}</option>` : ''}${list.map(x => html`<option>${x}</option>`)}`;
const MODELS = Object.keys(TESLA);
const years = () => { const n = new Date().getFullYear(); return Array.from({ length: n - 2015 }, (_, i) => n - i); };
const F = (label, inner, req) => html`<label class="fld"><span>${label}${req ? html`<i>필수</i>` : ''}</span>${inner}</label>`;
const car = () => html`${F('모델', html`<select name="model" required>${opt(MODELS, '선택')}</select>`, 1)}${F('세부 등급', html`<select name="trim">${opt([], '모델을 먼저 선택')}</select>`)}`;
const iso = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
const PARTS = {
  buy: () => '',
  sell: () => html`${car()}${F('연식', html`<select name="year" required>${opt(years(), '선택')}</select>`, 1)}${F('주행거리(km)', html`<input name="km" inputmode="numeric" maxlength="9" placeholder="예: 42000" required>`, 1)}${F('사고 이력', html`<select name="accident">${opt(['사고 없음', '단순 교환', '사고 있음', '잘 모름'], '선택')}</select>`)}${F('희망 가격(만원)', html`<input name="price" inputmode="numeric" maxlength="6" placeholder="선택 입력">`)}
    <div class="fld fld--w"><span>차량 사진 (최대 6장)</span><label class="btn btn--line">사진 선택<input type="file" name="photos" accept="image/*" multiple class="sr"></label><div class="pics" id="pics"></div><small>외관 4면, 실내, 계기 화면이 있으면 견적이 정확해집니다. 촬영 위치 정보는 지우고 올립니다.</small></div>`,
  visit: () => html`${F('방문 희망일', html`<input type="date" name="visitDate" min="${iso(new Date(Date.now() + 864e5))}" required>`, 1)}${F('희망 시간', html`<select name="visitTime" required>${opt(['오전', '점심', '오후', '저녁'], '선택')}</select>`, 1)}`,
  want: () => html`${car()}${F('예산', html`<select name="budget">${opt(['3,000만원 이하', '4,000만원 이하', '5,000만원 이하', '6,000만원 이하', '8,000만원 이하', '1억원 이하', '상관없음'], '선택')}</select>`)}${F('연식', html`<select name="year">${opt(years().slice(0, 8).map(y => `${y}년 이후`), '상관없음')}</select>`)}${F('주행거리', html`<select name="km">${opt(['2만 km 이하', '5만 km 이하', '8만 km 이하'], '상관없음')}</select>`)}`,
};
const GO = { buy: '상담 신청', sell: '매입 견적 요청', visit: '방문 예약 요청', want: '희망 매물 등록' };
const DONE = { buy: '상담을 접수했습니다', sell: '판매 상담을 접수했습니다', visit: '방문 예약을 요청했습니다', want: '희망 매물을 등록했습니다' };
const NEXT = { buy: '남겨주신 번호로 연락드리겠습니다.', sell: '차량 정보를 확인한 뒤 연락드리겠습니다. 최종 매입 가격은 실차 확인 후 정해집니다.', visit: '아직 확정된 예약이 아닙니다. 일정을 확인한 뒤 연락드려 확정합니다.', want: '조건에 맞는 차량이 들어오면 남겨주신 번호로 연락드리겠습니다.' };
const DETAIL = ['model', 'trim', 'year', 'km', 'budget', 'price', 'accident', 'visitDate', 'visitTime'];

async function shrink(file) {
  const i = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(i.width, i.height)), c = document.createElement('canvas');
  c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
  return new Promise((r, j) => c.toBlob(b => b ? r(b) : j(new Error()), 'image/jpeg', .82));
}

export function leadForm(root, type, { home, dealer, vehicle }) {
  if (!configured || home.formsOpen !== true) {
    return set(root, noContact(dealer, home) ? html`<p class="empty"><b>상담 준비 중입니다</b>연락처가 등록되면 이곳에서 안내합니다.</p>`
      : html`<div class="formoff"><p>${type === 'sell' ? '모델, 연식, 주행거리와 차량 사진을 보내주시면 담당자가 직접 안내해 드립니다.' : '원하시는 내용을 남겨주시면 담당자가 직접 답변합니다.'}</p><div class="ctas">${ctaButtons(dealer, home)}</div></div>`);
  }
  let photos = [];
  set(root, html`<form class="lead" novalidate>
    ${vehicle ? html`<p class="lead__car">문의 차량 <b>${vehicle.name}</b></p>` : ''}
    <div class="lead__grid">${PARTS[type]()}${F('이름', html`<input name="name" maxlength="40" autocomplete="name" required>`, 1)}${F('연락처', html`<input name="phone" type="tel" inputmode="tel" maxlength="16" autocomplete="tel" placeholder="010-0000-0000" required>`, 1)}
    <label class="fld fld--w"><span>${type === 'sell' ? '차량 상태와 요청 사항' : '문의 내용'}</span><textarea name="message" rows="4" maxlength="1000"></textarea></label></div>
    <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
    <div class="consent"><label><input type="checkbox" name="consent" required><span>개인정보 수집·이용에 동의합니다 <i>필수</i></span></label>
      <dl><div><dt>수집 항목</dt><dd>${CONSENT.items}</dd></div><div><dt>이용 목적</dt><dd>${CONSENT.purpose}</dd></div><div><dt>보유 기간</dt><dd>${CONSENT.keep}</dd></div></dl><p>${CONSENT.deny}</p></div>
    <p class="lead__err" role="alert"></p>
    <button class="btn btn--red lead__go">${GO[type]}</button></form>`);
  const f = $('form', root), err = $('.lead__err', root), t0 = Date.now();
  f.addEventListener('focusin', () => trackOnce('form', type, { page: type, v: vehicle?.id }), { once: true });
  f.model?.addEventListener('change', () => set(f.trim, opt(TESLA[f.model.value] || [], '선택')));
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
    const bad = (el, m) => { err.textContent = m; el?.focus(); };
    if (f.website.value || Date.now() - t0 < 1500) return bad(null, '잠시 후 다시 시도해 주세요.');
    const miss = [...f.elements].find(x => x.required && x.type !== 'checkbox' && !x.value.trim());
    if (miss) return bad(miss, `필수 항목을 입력해 주세요: ${miss.closest('.fld')?.querySelector('span')?.firstChild?.textContent || ''}`);
    const phone = f.phone.value.replace(/\D/g, ''); if (!/^0\d{8,11}$/.test(phone)) return bad(f.phone, '연락처를 확인해 주세요.');
    if (f.visitDate && f.visitDate.value < f.visitDate.min) return bad(f.visitDate, '내일 이후 날짜를 선택해 주세요.');
    if (!f.consent.checked) return bad(f.consent, '개인정보 수집·이용 동의가 필요합니다.');
    const detail = {};
    for (const k of DETAIL) { const v = f.elements[k]?.value?.trim(); if (v) detail[k] = type === 'sell' && ['km', 'price'].includes(k) ? v.replace(/\D/g, '') : v; }
    if (photos.length) detail.photos = String(photos.length);
    const id = uid(20), lead = { type, name: f.name.value.trim(), phone, message: f.message.value.trim(), detail, consent: true, consentVer: CONSENT.ver, sid, src };
    if (vehicle) { lead.vehicleId = vehicle.id; lead.vehicleName = vehicle.name.slice(0, 80); }
    const b = $('.lead__go', root); b.disabled = true; b.textContent = '보내는 중';
    try {
      await api.createLead(id, lead); track('lead', { page: type, v: vehicle?.id });
      let failed = 0;
      for (let i = 0; i < photos.length; i++) { b.textContent = `사진 보내는 중 ${i + 1}/${photos.length}`; try { await api.uploadLeadPhoto(id, i, photos[i].blob); } catch (x) { console.error(x); failed++; } }
      set(root, html`<div class="done" role="status" tabindex="-1"><h2>${DONE[type]}</h2><p>${NEXT[type]}</p>${failed ? html`<p class="warn">사진 ${failed}장은 전송하지 못했습니다. 연락드릴 때 다시 요청하겠습니다.</p>` : ''}<div class="ctas">${ctaButtons(dealer, home, ['전화하기', '카카오톡 하기'])}</div></div>`);
      $('.done', root).focus(); root.scrollIntoView({ block: 'center' });
    } catch (x) { console.error(x); b.disabled = false; b.textContent = GO[type]; bad(null, '접수하지 못했습니다. 인터넷 연결을 확인하시거나 전화로 문의해 주세요.'); }
  };
}
