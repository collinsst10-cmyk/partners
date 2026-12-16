// 관심차량·비교에서 쓰는 아래 선택창: 차량 고르기, 대표에게 한 번에 묻기(차량 상세 상담하기와 같은 양식으로 업무앱 상담문의에 접수)
import { $, set, html, raw, man, copyText, toast } from './util.js';
import { fullName } from './model.js';
import { contactLinks } from './detail.js';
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

// 창 안의 사진은 지연 로딩을 쓰지 않는다(iOS Safari에서 dialog 안 lazy 이미지가 안 불러와져 검은 칸으로 보였다). 작은 사진이 없으면 중간 크기로
const thumb = v => { const u = v.cover?.mid && api.urls(v.id, v.cover.mid); return html`<span class="wsh__img">${u ? html`<img src="${u.s}" alt="" width="64" height="48" decoding="async" data-m="${u.m}" onerror="this.onerror=null;this.src=this.dataset.m">` : ''}</span>`; };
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

/* 대표에게 한 번에 묻기(v3.97): 차량 상세 '상담하기'와 같은 한 화면 상담 양식을 쓰고, 고른 관심차량을 문의 차량으로 붙여 업무앱 상담문의(leads)로 접수한다.
   차량 고르기 → 전화·카카오톡 한 줄 → 궁금한 점 → 이름·휴대폰 → 동의 → 상담 신청. 긴 문구 편집창은 없다.
   대표가 보는 신청 내용은 차량마다 이름·가격·관리번호 한 줄. 온라인 접수가 꺼져 있으면 전화·카카오톡과 짧은 문구 복사만 */
const carLine = v => [fullName(v), v.price != null && v.price !== '' && man(v.price), v.stockNo].filter(Boolean).join(' · ');
// 문자·카카오톡에 붙여 넣는 짧은 문구. 관리번호가 없는 차가 있을 때만 매물 주소를 붙인다
export const askText = list => !list.length ? '' : [list.length > 1 ? `관심 차량 ${list.length}대 상담 원해요.` : '관심 차량 상담 원해요.', ...list.map((v, i) => `${i + 1}. ${carLine(v)}`),
  ...list.filter(v => !v.stockNo).map(v => new URL(to('car/?id=' + v.id), location.href).href)].join('\n');
const askName = list => `${fullName(list[0])}${list.length > 1 ? ` 외 ${list.length - 1}대` : ''}`.slice(0, 80);
// 전화·카카오톡: 같은 크기의 둥근 사각 배지 + 채운 모양(카톡 = 노란 바탕 말풍선, 전화 = 흰 바탕 수화기)
const badge = (k, d) => raw(`<span class="ways__b ways__b--${k}" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${d}"/></svg></span>`);
const I2 = {
  tel: badge('tel', 'M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z'),
  chat: badge('kakao', 'M12 3.6c-5 0-9.1 3.2-9.1 7.1 0 2.5 1.7 4.8 4.3 6l-1 3.7c-.1.4.3.7.6.5l4.4-2.9h.8c5 0 9.1-3.2 9.1-7.2S17 3.6 12 3.6z'),
};
// 전화·카카오톡 버튼(차량 상세와 같은 모양). row: 한 줄 균등
export const ways = (c, row) => html`<div class="ways${row ? ' ways--row' : ''}">${c.tel ? html`<a href="${c.tel}">${I2.tel}<b>전화 상담</b></a>` : ''}${c.kakao ? html`<a href="${c.kakao}" target="_blank" rel="noopener">${I2.chat}<b>카카오톡 상담</b></a>` : ''}</div>`;
const css = href => document.querySelector(`link[href$="${href}"]`) ? null : new Promise(r => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '../css/' + href; l.onload = l.onerror = r; document.head.append(l); });
export async function askSheet(cars, { dealer, home } = {}, page = 'wish', pre) {
  const live = cars.filter(v => v.status !== 'sold'), c = contactLinks(dealer, home), open = home?.formsOpen === true;
  if (!live.length) return toast('상담할 수 있는 차량이 없습니다');
  const sel = new Set((pre?.length ? pre : live.map(v => v.id)).filter(id => live.some(v => v.id === id)).slice(0, 5));
  track('cta', { page, v: 'ask' });
  const chosen = () => live.filter(v => sel.has(v.id));
  await Promise.all([css('consult.css'), open && css('pages.css')]);
  let done = false;
  const s = sheet('대표에게 물어보기', body => {
    // 양식은 한 번만 만들고(입력값 유지) 차량 목록만 다시 그린다
    if (!$('.wa__cars', body)) set(body, html`<div class="wa__cars"></div>${ways(c, 'row')}<div class="lf"></div>${!open ? html`<button class="wa__cp" type="button" data-cp>${IC.copy}문구 복사${c.kakao ? ' 후 카카오톡' : ''}</button>` : ''}`);
    set($('.wa__cars', body), done ? '' : pickList(live, sel, '상담할 차량'));
  }, async e => {
    const p = e.target.closest('[data-pk]');
    if (p) { const id = p.dataset.pk; if (sel.has(id)) { if (sel.size === 1) return toast('한 대 이상 골라 주세요'); sel.delete(id); } else if (sel.size >= 5) return toast('한 번에 5대까지 물어볼 수 있습니다'); else sel.add(id); return s.redraw(); }
    if (e.target.closest('[data-cp]')) {
      const ok = await copyText(askText(chosen())); track('consult', { page, v: `${page}-copy`, n: sel.size });
      if (!ok) return toast('복사하지 못했습니다');
      toast(c.kakao ? '문구를 복사했습니다. 카카오톡에 붙여 넣어 주세요' : '문구를 복사했습니다');
      if (c.kakao) setTimeout(() => window.open(c.kakao, '_blank', 'noopener'), 400);
    }
  });
  s.d.classList.add('wsh--cs', 'wsh--wa');
  if (!open) return;
  const { leadForm } = await import('./leadform.js'), box = $('.lf', s.d);
  const list = () => chosen();
  leadForm(box, 'buy', { home, dealer, compact: true,
    vehicle: () => { const l = list(); return { id: l[0].id, name: askName(l) }; },
    extra: () => { const l = list(); return { summary: `관심차량 ${l.length}대: ${l.map(carLine).join(' / ')}` }; },
    onDone: () => { done = true; track('consult', { page, v: `${page}-app`, n: sel.size }); s.redraw(); $('.ways', s.d)?.remove(); } });
}
