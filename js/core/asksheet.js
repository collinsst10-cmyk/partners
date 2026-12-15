// 관심차량·비교에서 쓰는 아래 선택창: 차량 고르기, 대표에게 한 번에 묻기(업무앱 상담으로 바로 전달). 보내기 전 문구를 고객이 직접 확인한다
import { $, set, html, raw, man, km, copyText, toast } from './util.js';
import { fullName } from './model.js';
import { contactLinks } from './detail.js';
import { CONSENT } from './model.js';
import { sid } from './track.js';
import { to } from './site.js';
import { track } from './track.js';
import * as api from './public-api.js';

const svg = p => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`);
export const IC = {
  sms: svg('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'),
  copy: svg('<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  send: svg('<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
};
const inApp = /KAKAOTALK|Instagram|FBAN|FBAV|NAVER\(inapp|Line\//i.test(navigator.userAgent);
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

/* 아래에서 올라오는 창. paint(body)로 내용을 그리고 onClick으로 누른 것을 처리한다 */
export function sheet(title, paint, onClick) {
  const d = document.createElement('dialog'); d.className = 'wsh'; d.setAttribute('aria-label', title);
  set(d, html`<div class="wsh__top"><h2>${title}</h2><button type="button" data-x aria-label="닫기">${IC.x}</button></div><div class="wsh__body"></div>`);
  const body = $('.wsh__body', d), redraw = () => { const y = body.scrollTop; paint(body); body.scrollTop = y; };
  const close = () => { if (d.classList.contains('is-out')) return; d.classList.add('is-out'); setTimeout(() => d.close(), calm() ? 0 : 180); };
  d.onclick = e => { if (e.target === d || e.target.closest('[data-x]')) return close(); onClick?.(e, { redraw, close, d }); };
  d.oncancel = e => { e.preventDefault(); close(); };
  d.onclose = () => { document.documentElement.style.overflow = ''; d.remove(); };
  d.tabIndex = -1; document.body.append(d); redraw(); d.showModal(); d.focus({ preventScroll: true }); document.documentElement.style.overflow = 'hidden';
  return { d, redraw, close };
}

const thumb = v => html`<span class="wsh__img"><img src="${api.urls(v.id, v.cover.mid).s}" alt="" width="64" height="48" loading="lazy"></span>`;
// 고를 수 있는 차량 목록(체크). sel은 Set
export const pickList = (cars, sel, label) => html`<ul class="wsh__cars" role="group" aria-label="${label}">${cars.map(v => html`<li><button type="button" role="checkbox" data-pk="${v.id}" aria-checked="${sel.has(v.id)}">${thumb(v)}<span><b>${fullName(v)}</b><small>${man(v.price)}</small></span><i class="wsh__ck">${IC.check}</i></button></li>`)}</ul>`;

/* 차량을 고른 뒤 한 가지 일을 한다(비교·공유). max: 고를 수 있는 최대 대수, min: 버튼이 켜지는 최소 대수 */
export function pickSheet({ title, cars, sel, min = 1, max = 30, act, go }) {
  sel = new Set([...sel].filter(id => cars.some(v => v.id === id)).slice(0, max));
  sheet(title, body => set(body, html`${max < 30 ? html`<p class="wsh__hint">${max}대까지 고를 수 있습니다</p>` : ''}${pickList(cars, sel, title)}<div class="wsh__foot"><button class="btn btn--light" type="button" data-go ${sel.size < min ? raw('disabled') : ''}>${act(sel.size)}</button></div>`),
    (e, { redraw, close }) => {
      const p = e.target.closest('[data-pk]');
      if (p) { const id = p.dataset.pk; if (sel.has(id)) sel.delete(id); else if (sel.size >= max) return toast(`${max}대까지 고를 수 있습니다`); else sel.add(id); return redraw(); }
      if (e.target.closest('[data-go]')) { close(); go([...sel]); }
    });
}

/* 대표에게 한 번에 묻기: 고른 차량을 대표가 한눈에 구분하도록(같은 이름 차량도) 연식·주행거리·색상·가격·관리번호를 차량마다 적고, 매물 주소는 맨 아래 하나만 둔다.
   고객이 문구를 확인하고 '대표에게 보내기'를 누르면 대표 상담(consults)으로 바로 들어가 업무앱 상담문의에 보이고 대표 휴대폰에 알림이 간다.
   이 기기에 진행 중인 상담이 있으면 그 대화에 이어서 보내고, 처음이면 이름(필수)·연락처(선택)·동의만 받는다. 온라인 접수가 꺼져 있으면 전화·문구 복사만 */
const carLines = (v, i) => [`${i + 1}. ${fullName(v)}`,
  [v.year && `${v.year}년`, v.km != null && v.km >= 0 && km(v.km), v.extColor].filter(Boolean).join(' · '),
  [v.price != null && v.price !== '' && man(v.price), v.stockNo && `관리번호 ${v.stockNo}`].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
export const askLink = list => new URL(to(list.length > 1 ? 'compare/?view=list&ids=' + list.map(v => v.id).join(',') : 'car/?id=' + list[0].id), location.href).href;
export const askText = list => !list.length ? '' : [`안녕하세요. 관심 차량 ${list.length > 1 ? list.length + '대 중 어떤 차가 좋을지' : '상담을'} 여쭤보고 싶어요.`,
  ...list.map(carLines), `차량 보기\n${askLink(list)}`].join('\n\n');
const askName = list => `${fullName(list[0])}${list.length > 1 ? ` 외 ${list.length - 1}대` : ''}`.slice(0, 80);
export function askSheet(cars, { dealer, home } = {}, page = 'wish', pre) {
  const live = cars.filter(v => v.status !== 'sold'), c = contactLinks(dealer, home), open = home?.formsOpen === true;
  if (!live.length) return toast('상담할 수 있는 차량이 없습니다');
  const sel = new Set((pre?.length ? pre : live.map(v => v.id)).filter(id => live.some(v => v.id === id)).slice(0, 5));
  track('cta', { page, v: 'ask' });
  const chosen = () => live.filter(v => sel.has(v.id));
  // 이 기기의 진행 중인 상담(있으면 이름을 다시 묻지 않는다). 새로 로그인하지 않고 확인만 한다
  const st = { room: undefined, agree: false, busy: false, done: false, err: '', name: '', phone: '' };
  const chat = import('./chat.js');
  if (open) chat.then(async C => { const me = await C.peek(); const r = me ? await C.myConsult(me) : null; st.room = r?.status === 'open' ? r : null; }).catch(() => { st.room = null; }).finally(() => s.redraw());
  const s = sheet('대표에게 물어보기', body => {
    if (st.done) return set(body, html`<div class="wsh__done" role="status"><i>${IC.check}</i><b>대표에게 보냈어요</b><p>답장이 오면 상담 화면에서 바로 볼 수 있어요.</p>
      <div class="wsh__foot wsh__foot--col"><a class="btn btn--light" href="${to('chat/')}">상담 화면 열기</a><button class="btn btn--line btn--quiet" type="button" data-x>닫기</button></div></div>`);
    const msg = askText(chosen()), off = !sel.size, first = open && st.room === null;
    set(body, html`${pickList(live, sel, '상담할 차량')}
      <p class="wsh__lbl">보낼 문구 <small>보내기 전 확인해 주세요</small></p><pre class="wsh__msg">${off ? '차량을 골라 주세요' : msg}</pre>
      ${first ? html`<div class="wsh__who"><label><span>이름</span><input name="nm" maxlength="40" autocomplete="name" value="${st.name}" placeholder="필수"></label>
        <label><span>연락처</span><input name="ph" type="tel" inputmode="tel" maxlength="16" autocomplete="tel" value="${st.phone}" placeholder="선택"></label></div>
        <button type="button" class="wsh__agree" role="checkbox" aria-checked="${st.agree}" data-agree><i>${IC.check}</i>개인정보 수집·이용에 동의합니다</button>
        <p class="wsh__fine">이름·연락처(선택)·상담 내용 · ${CONSENT.purpose} · ${CONSENT.keep} 보관</p>` : ''}
      ${st.err ? html`<p class="wsh__err" role="alert">${st.err}</p>` : ''}
      <div class="wsh__foot wsh__foot--col">${open ? html`<button class="btn btn--light" type="button" data-send ${off || st.busy || st.room === undefined ? raw('disabled') : ''}>${IC.send}${st.busy ? '보내는 중' : '대표에게 보내기'}</button>`
        : html`${c.tel ? html`<a class="btn btn--light" href="${c.tel}">전화 상담</a>` : ''}
        <button class="btn btn--line" type="button" data-cp ${off ? raw('disabled') : ''}>${IC.copy}문구 복사${c.kakao ? ' 후 카카오톡' : ''}</button>`}</div>`);
  }, async (e, { redraw }) => {
    const p = e.target.closest('[data-pk]');
    if (p) { const id = p.dataset.pk; if (sel.has(id)) sel.delete(id); else if (sel.size >= 5) return toast('한 번에 5대까지 물어볼 수 있습니다'); else sel.add(id); return redraw(); }
    if (e.target.closest('[data-agree]')) { st.agree = !st.agree; return redraw(); }
    if (e.target.closest('[data-cp]')) {
      const ok = await copyText(askText(chosen())); track('consult', { page, v: `${page}-copy`, n: sel.size });
      if (!ok) return toast('복사하지 못했습니다');
      toast(c.kakao ? '문구를 복사했습니다. 카카오톡에 붙여 넣어 주세요' : '문구를 복사했습니다');
      if (c.kakao) setTimeout(() => window.open(c.kakao, '_blank', 'noopener'), 400);
      return;
    }
    if (!e.target.closest('[data-send]') || st.busy) return;
    const list = chosen(), text = askText(list), d = s.d;
    if (st.room === null) {
      st.name = $('[name=nm]', d).value.trim(); st.phone = $('[name=ph]', d).value;
      const ph = st.phone.replace(/\D/g, '');
      st.err = !st.name ? '이름을 입력해 주세요' : ph && !/^0\d{8,11}$/.test(ph) ? '연락처를 확인해 주세요' : !st.agree ? '개인정보 수집·이용 동의가 필요합니다' : '';
      if (st.err) return redraw();
    }
    st.busy = true; st.err = ''; redraw();
    try {
      const C = await chat;
      if (st.room) await C.send('guest', st.room.id, text);
      else await C.start(await C.guest(), { name: st.name, phone: st.phone.replace(/\D/g, ''), topic: 'wish', vehicleId: list[0].id, vehicleName: askName(list), sid }, text);
      track('consult', { page, v: `${page}-app`, n: list.length });
      st.done = true;
    } catch (x) { console.error(x); st.err = '보내지 못했습니다. 잠시 후 다시 시도하거나 전화로 연락해 주세요'; }
    st.busy = false; redraw();
  });
  // 다시 그려도 입력한 이름·연락처가 남게
  s.d.addEventListener('input', e => { if (e.target.name === 'nm') st.name = e.target.value; else if (e.target.name === 'ph') st.phone = e.target.value; });
}
