// 내 차 판매: 세 화면(차량·사진·연락처)을 위로 넘기며 버튼으로 입력한다. 접수는 기존 leads(type sell)를 그대로 쓴다.
// 예상 가격은 보여주지 않는다(최종 가격은 실차 확인 후). 온라인 접수가 꺼져 있으면 기존 안내(전화·카카오톡)를 쓴다.
import { $, $$, set, html, raw, uid, toast } from '../core/util.js';
import { leadForm, shrink } from '../core/leadform.js';
import { configured } from '../core/firebase.js';
import * as api from '../core/public-api.js';
import { TESLA, CONSENT, fullName } from '../core/model.js';
import { ctaButtons } from '../core/site.js';
import { shareLink } from '../core/detail.js';
import { sid, src, track, trackOnce } from '../core/track.js';
import * as S from '../core/suite-api.js';

const svg = d => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`);
const I = {
  cam: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.500"/>'),
  ok: svg('<path d="M5 12.500l4.500 4.500L19 7.500"/>'),
  down: svg('<path d="M6 9l6 6 6-6"/>'),
  swap: svg('<path d="M7 7h12l-3-3M17 17H5l3 3"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  share: svg('<path d="M12 3v12M7 8l5-5 5 5M5 13v8h14v-8"/>'),
};
const MODELS = [['Model S', 'S'], ['Model 3', '3'], ['Model X', 'X'], ['Model Y', 'Y']];
const KM = ['3만 이하', '3~6만', '6~10만', '10~15만', '15만 이상'];
const AP = ['기본', 'EAP', 'FSD', '모름'];
const ACC = ['없음', '단순 교환', '있음', '모름'];
const SLOTS = ['앞', '뒤', '왼쪽', '오른쪽', '실내', '계기판'];
const FLOW = [['접수', '완료'], ['연락', '전화'], ['진단', '실차 확인'], ['매입', '가격·이전']];
// 화면 맨 위 약속. 관리자 HOME 설정(상담)에서 바꾼다. 기본 문구는 약속이 되지 않는 사실만 쓴다
const PROMISE = '대표가 직접 매입합니다\n실차 확인 후 가격을 제안합니다';
const promise = h => String(h.sellPromise || PROMISE).split('\n').map(s => s.trim()).filter(Boolean).slice(0, 3);
const years = () => { const n = new Date().getFullYear(); return Array.from({ length: n - 2016 }, (_, i) => String(n - i)); };
const chips = (name, list, cls = '') => html`<div class="sl__chips ${cls}" role="radiogroup">${list.map(x => html`<label class="sl__ch"><input type="radio" name="${name}" value="${x}"><span>${x}</span></label>`)}</div>`;
const grp = (t, inner, req, row) => html`<fieldset class="sl__g ${row ? 'sl__g--row' : ''}"><legend>${t}${req ? html`<i class="sl__req" aria-label="필수"></i>` : ''}</legend>${inner}</fieldset>`;
const head = (n, t, extra = '') => html`<header class="sl__hd"><small>${n} / 3</small><h2>${t}</h2>${extra}</header>`;
const next = (to, t = '다음') => html`<button type="button" class="sl__next" data-go="${to}" aria-label="${t}">${I.down}</button>`;

export default async function (root, ctx) {
  const { home, dealer } = ctx;
  if (!configured || home.formsOpen !== true) { set(root, html`<section class="pg pg--form"><div class="pg__head"><h1>내 차 판매</h1></div><div id="lf"></div></section>`); return leadForm($('#lf'), 'sell', ctx); }

  // 차량 상세의 '대차'로 들어오면 보던 차량을 함께 접수한다
  const q = new URLSearchParams(location.search), vid = /^[a-z0-9]{6,40}$/i.test(q.get('car') || '') ? q.get('car') : '';
  let car = null;
  if (vid) try { const x = await api.getVehicle(vid); if (x && x.vehicle.status !== 'sold') car = { id: vid, name: `${fullName(x.vehicle)} (${x.vehicle.stockNo})` }; } catch (e) { console.error(e); }

  const pics = Array(6).fill(null);
  set(root, html`<form class="sl" novalidate>
    <section class="sl__pg" id="sl1" aria-label="1단계 내 차">
      ${head(1, '내 차', html`<button type="button" class="sl__share" data-share aria-label="이 화면 링크 공유">${I.share}</button>`)}
      <ul class="sl__promise">${promise(home).map(t => html`<li>${I.ok}<span>${t}</span></li>`)}</ul>
      ${car ? html`<p class="sl__car">${I.swap}<span>대차 희망 <b>${car.name}</b></span></p>` : ''}
      ${grp('모델', html`<div class="sl__models" role="radiogroup">${MODELS.map(([v, l]) => html`<label class="sl__m"><input type="radio" name="model" value="${v}"><b>${l}</b></label>`)}</div>`, 1)}
      ${grp('트림', html`<div id="sltrim"><p class="sl__hint">모델을 먼저 고르세요</p></div>`)}
      ${grp('연식', chips('year', years(), 'sl__chips--x'), 1)}
      ${grp('주행거리 km', chips('km', KM, 'sl__chips--x'), 1)}
      ${grp('오토파일럿', chips('ap', AP), 0, 1)}
      ${grp('SOH', html`<label class="sl__soh"><input name="soh" inputmode="numeric" maxlength="3" placeholder="모르면 비워 두세요" aria-label="배터리 SOH 퍼센트"><span>%</span></label>`, 0, 1)}
      ${grp('사고', chips('accident', ACC), 0, 1)}
      ${next('sl2')}
    </section>
    <section class="sl__pg" id="sl2" aria-label="2단계 사진">
      ${head(2, '사진')}
      <p class="sl__sub">선택 · 있으면 견적이 정확해집니다</p>
      <div class="sl__pics" id="slpics"></div>
      ${next('sl3')}
    </section>
    <section class="sl__pg" id="sl3" aria-label="3단계 연락처">
      ${head(3, '연락처')}
      ${grp('희망', html`<div class="sl__chips" role="radiogroup">${['판매', '대차'].map(x => html`<label class="sl__ch"><input type="radio" name="kind" value="${x}" ${x === (car ? '대차' : '판매') ? raw('checked') : ''}><span>${x}</span></label>`)}</div>`)}
      <label class="sl__in"><span>이름</span><input name="name" maxlength="40" autocomplete="name" required></label>
      <label class="sl__in"><span>연락처</span><input name="phone" type="tel" inputmode="tel" maxlength="16" autocomplete="tel" placeholder="010-0000-0000" required></label>
      <label class="sl__in"><span>희망가 <small>선택</small></span><input name="price" inputmode="numeric" maxlength="6" placeholder="만원"></label>
      <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
      <div class="sl__ok"><label><input type="checkbox" name="consent" required><span>개인정보 수집·이용 동의</span></label>
        <details><summary>내용</summary><dl><div><dt>수집 항목</dt><dd>${CONSENT.items}</dd></div><div><dt>이용 목적</dt><dd>${CONSENT.purpose}</dd></div><div><dt>보유 기간</dt><dd>${CONSENT.keep}</dd></div></dl><p>${CONSENT.deny}</p></details></div>
      <p class="sl__err" role="alert"></p>
      <button class="btn btn--red sl__go">매입 상담 접수</button>
      <p class="sl__note">가격은 실차 진단 후 제안합니다</p>
    </section></form>`);

  const f = $('form', root), err = $('.sl__err', root), t0 = Date.now();
  f.addEventListener('focusin', () => trackOnce('form', 'sell', { page: 'sell', v: car?.id }), { once: true });
  f.addEventListener('change', e => {
    if (e.target.name === 'model') set($('#sltrim', root), chips('trim', TESLA[e.target.value] || [], 'sl__chips--x'));
    if (e.target.type === 'radio') e.target.closest('.sl__g')?.classList.remove('is-miss');
  });
  f.soh.addEventListener('input', () => { f.soh.value = f.soh.value.replace(/\D/g, ''); if (+f.soh.value > 100) f.soh.value = '100'; });
  f.price.addEventListener('input', () => { f.price.value = f.price.value.replace(/\D/g, ''); });
  // 오너 커뮤니티·지인에게 보내는 링크. 유입 경로가 'share'로 기록된다
  $('[data-share]', root).onclick = () => { track('share', { page: 'sell' }); shareLink('테슬라 직거래 매입 | PARTNERS', new URL('?utm_source=share&utm_medium=sell', location.href.split('?')[0]).href); };
  root.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) $('#' + b.dataset.go, root).scrollIntoView({ behavior: 'smooth', block: 'start' }); });

  /* 사진: 칸마다 한 장. 위치 정보는 다시 그리면서 지워진다 */
  const drawPics = () => set($('#slpics', root), html`${SLOTS.map((l, i) => pics[i]
    ? html`<div class="sl__pic is-on"><img src="${pics[i].url}" alt="${l} 사진"><button type="button" data-rm="${i}" aria-label="${l} 사진 지우기">${I.x}</button><span>${l}</span></div>`
    : html`<label class="sl__pic">${I.cam}<span>${l}</span><input type="file" accept="image/*" data-slot="${i}" class="sr"></label>`)}`);
  drawPics();
  $('#slpics', root).addEventListener('change', async e => {
    const i = +e.target.dataset.slot, x = e.target.files?.[0]; if (!x) return;
    try { const b = await shrink(x); pics[i] = { blob: b, url: URL.createObjectURL(b) }; } catch { toast('열 수 없는 사진 형식입니다. JPG로 올려 주세요.', 'bad'); }
    drawPics();
  });
  $('#slpics', root).addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) { e.preventDefault(); pics[+b.dataset.rm] = null; drawPics(); } });

  const val = n => f.elements[n]?.value?.trim() || '';
  let sentId = null;
  f.onsubmit = async e => {
    e.preventDefault(); err.textContent = '';
    const miss = [['model', '모델'], ['year', '연식'], ['km', '주행거리']].filter(([n]) => !val(n));
    $$('.sl__g', root).forEach(g => g.classList.toggle('is-miss', miss.some(([n]) => g.querySelector(`[name="${n}"]`))));
    if (miss.length) { err.textContent = `${miss.map(x => x[1]).join(', ')}을(를) 골라 주세요.`; return $('#sl1', root).scrollIntoView({ behavior: 'smooth' }); }
    if (f.website.value || Date.now() - t0 < 1500) { err.textContent = '잠시 후 다시 시도해 주세요.'; return; }
    if (!val('name')) { err.textContent = '이름을 입력해 주세요.'; return f.name.focus(); }
    const phone = val('phone').replace(/\D/g, ''); if (!/^0\d{8,11}$/.test(phone)) { err.textContent = '연락처를 확인해 주세요.'; return f.phone.focus(); }
    if (!f.consent.checked) { err.textContent = '개인정보 수집·이용 동의가 필요합니다.'; return f.consent.focus(); }
    // 보안 규칙의 기존 항목만 쓴다: 오토파일럿·SOH는 options, 판매/대차는 kind
    const ap = val('ap'), soh = val('soh'), kind = val('kind') || '판매';
    const detail = { model: val('model'), year: val('year'), km: `${val('km')} km`, kind };
    if (val('trim')) detail.trim = val('trim');
    if (val('accident')) detail.accident = `사고 ${val('accident')}`;
    if (val('price')) detail.price = val('price');
    const opts = [ap && (ap === '모름' ? '오토파일럿 모름' : ap === '기본' ? '기본 오토파일럿' : ap), soh && `SOH ${soh}%`].filter(Boolean).join(' · ');
    if (opts) detail.options = opts;
    const up = pics.map((p, i) => p && [SLOTS[i], p.blob]).filter(Boolean);
    if (up.length) detail.photos = String(up.length);
    const id = sentId ??= uid(20), lead = { type: 'sell', name: val('name'), phone, message: up.length ? `사진: ${up.map(x => x[0]).join(', ')}` : '', detail, consent: true, consentVer: CONSENT.ver, sid, src };
    if (car && kind === '대차') { lead.vehicleId = car.id; lead.vehicleName = car.name.slice(0, 80); }
    const b = $('.sl__go', root); b.disabled = true; b.textContent = '보내는 중';
    try {
      await api.createLead(id, lead); track('lead', { page: 'sell', v: lead.vehicleId });
      let failed = 0;
      for (let i = 0; i < up.length; i++) { b.textContent = `사진 ${i + 1}/${up.length}`; try { await api.uploadLeadPhoto(id, i, up[i][1]); } catch (x) { console.error(x); failed++; } }
      done(root, { no: S.leadNo(id), detail, car: lead.vehicleName, failed, dealer, home });
    } catch (x) {
      console.error(x); b.disabled = false; b.textContent = '매입 상담 접수';
      err.textContent = x.code === 'permission-denied' && b.dataset.tried ? '이미 접수되었을 수 있습니다. 전화로 확인해 주세요.' : '접수하지 못했습니다. 인터넷 연결을 확인하시거나 전화로 문의해 주세요.'; b.dataset.tried = 1;
    }
  };
}

function done(root, { no, detail, car, failed, dealer, home }) {
  set(root, html`<section class="sl sl--done"><div class="sl__pg" role="status" tabindex="-1">
    <span class="sl__tick">${I.ok}</span><h2>접수했습니다</h2><p class="sl__no">${no}</p>
    <p class="sl__sum">${[detail.model, detail.trim, `${detail.year}년`, detail.km].filter(Boolean).join(' · ')}${car ? html`<br>대차 ${car}` : ''}</p>
    <ol class="sl__flow">${FLOW.map(([t, s], i) => html`<li class="${i ? '' : 'is-on'}"><i>${i + 1}</i><b>${t}</b><small>${s}</small></li>`)}</ol>
    ${failed ? html`<p class="warn">사진 ${failed}장은 보내지 못했습니다. 연락드릴 때 다시 요청하겠습니다.</p>` : ''}
    <div class="ctas">${ctaButtons(dealer, home, ['전화하기', '카카오톡 하기'])}</div></div></section>`);
  $('.sl__pg', root).focus(); scrollTo(0, 0);
}
