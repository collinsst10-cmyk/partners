// PARTNERS Business 공통 화면 부품
import { html, raw, set, $, $$, toMs } from '../../js/core/util.js';
import { STATUS } from '../../js/core/model.js';
import { demo, fs, mediaPath } from '../../js/core/firebase.js';
import * as api from '../../admin/js/api.js';

const P = {
  today: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/>',
  talk: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" stroke-width="2.4"/>',
  cars: '<path d="m5 11 1.7-4.3A2 2 0 0 1 8.5 5.5h7a2 2 0 0 1 1.8 1.2L19 11"/><rect x="3.5" y="11" width="17" height="6" rx="2"/><path d="M6 17v2M18 17v2"/><circle cx="7.5" cy="14" r=".9"/><circle cx="16.5" cy="14" r=".9"/>',
  shoot: '<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13.2" r="3.4"/>',
  reg: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4"/><path d="M12 10.5v6M9 13.5h6"/>',
  stats: '<path d="M4 4v16h16"/><path d="m7.5 15 4-4.5 3 2.5 5-6"/><path d="M16 7h3.5v3.5"/>',
  ops: '<path d="M10.3 3h3.4l.5 2.4 1.7.9 2.3-.9 1.7 2.9-1.8 1.6v2.2l1.8 1.6-1.7 2.9-2.3-.9-1.7.9-.5 2.4h-3.4l-.5-2.4-1.7-.9-2.3.9-1.7-2.9 1.8-1.6v-2.2L4.1 8.3l1.7-2.9 2.3.9 1.7-.9z"/><circle cx="12" cy="12" r="2.6"/>',
  back: '<path d="M15 5 8 12l7 7"/>',
  call: '<path d="M6.5 3.5 9.5 3l1.5 4.5-2.2 1.4a11 11 0 0 0 6.3 6.3l1.4-2.2L21 14.5l-.5 3A2.5 2.5 0 0 1 18 20 15 15 0 0 1 4 6a2.5 2.5 0 0 1 2.5-2.5z"/>',
  sms: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 10h8"/>',
  share: '<path d="M12 4v11M7.5 8.5 12 4l4.5 4.5"/><path d="M5 13v6h14v-6"/>',
  send: '<path d="M4 12 20 4l-6 16-3-7z"/>',
  bolt: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  // HOME 대시보드(같은 선 아이콘 굵기·모양)
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/><path d="M14 2a9 9 0 0 1 8 8M14 6a5 5 0 0 1 4 4"/>',
  carf: '<path d="m21 8-2 2-1.5-3.7A2 2 0 0 0 15.6 5H8.4a2 2 0 0 0-1.9 1.3L5 10 3 8"/><path d="M7 14h.01M17 14h.01"/><rect x="3" y="10" width="18" height="8" rx="2"/><path d="M5 18v2M19 18v2"/>',
  userplus: '<path d="M2 21a8 8 0 0 1 13.3-6"/><circle cx="10" cy="8" r="5"/><path d="M19 16v6M22 19h-6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  trend: '<path d="M22 7 13.5 15.5 8.5 10.5 2 17"/><path d="M16 7h6v6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M8 9l2 6 2-5 2 5 2-6M7 12h10"/>',
  doc: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 13h6M9 17h4"/>',
  pct: '<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  plug: '<path d="M12 22v-5M9 8V2M15 8V2M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8z"/>',
  alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  tune: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  tesla: '<path d="M2.6 4.6C8.2 2.3 15.8 2.3 21.4 4.6L20.9 5.6C15.5 3.6 8.5 3.6 3.1 5.6ZM3.3 6.5C5.6 5.7 8.2 5.3 10.4 5.3L12 8.1 13.6 5.3C15.8 5.3 18.4 5.7 20.7 6.5 19.6 6.9 18.6 7.7 18 8.7 16.8 8.1 15.4 7.9 14.2 8L12 21.6 9.8 8C8.6 7.9 7.2 8.1 6 8.7 5.4 7.7 4.4 6.9 3.3 6.5Z"/>',
};
export const ic = n => raw(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`);

// 상단 막대: 제목, 뒤로, 오른쪽 버튼
// 첫 화면(탭)은 고객 사이트처럼 PARTNERS 글자 로고 + 큰 제목, 하위 화면은 뒤로 + 제목
export const bar = (title, { back, right } = {}) => back
  ? html`<header class="bar"><a class="bar__btn" href="${back}" aria-label="뒤로">${ic('back')}</a><h1 class="bar__t">${title}</h1>${right || html`<span class="bar__sp"></span>`}</header>`
  : html`<header class="bar bar--top"><span class="wordmark">PARTNERS<small>BUSINESS</small></span></header>
    <div class="view-title"><h1 class="title">${title}</h1>${right || ''}</div>`;
export const chip = s => html`<span class="chip chip--${s}">${STATUS[s] || s}</span>`;
export const empty = (t, sub = '') => html`<div class="empty"><b>${t}</b>${sub ? html`<p>${sub}</p>` : ''}</div>`;
export const fail = e => html`<div class="empty"><b>불러오지 못했습니다</b><p>${api.errText(e)}</p><button class="btn" type="button" onclick="location.reload()">다시 시도</button></div>`;

export function ago(t) {
  const m = toMs(t); if (!m) return '';
  const s = (Date.now() - m) / 1000;
  if (s < 60) return '방금'; if (s < 3600) return `${Math.floor(s / 60)}분 전`; if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}일 전`;
  return new Date(m).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' });
}
// 'YYYY-MM-DD' 문자열이나 시간 값을 날짜 문자열로
export const dayKey = x => { if (!x) return ''; if (typeof x === 'string') return x.slice(0, 10); const m = toMs(x); if (!m) return ''; const d = new Date(m); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// 수정·사진 화면에서 돌아갈 차량 화면: 매물등록에서 왔으면 등록 완료(#/reg/…), 매물조회 등에서 왔으면 차량 관리(#/car/…)
let base = 'reg';
export const setCarHome = k => { base = k; };
export const carHome = id => `#/${base}/${id}`;

// 아래에서 올라오는 시트. 닫히면 지운다
export function sheet(content) {
  const d = document.createElement('dialog'); d.className = 'sheet'; set(d, html`<div class="sheet__in">${content}</div>`);
  // 닫기 버튼이 없는 시트는 오른쪽 위에 닫기(X)를 둔다. 휴대폰 뒤로 버튼으로도 닫힌다(js/core/back.js)
  if (!d.querySelector('[data-close]')) d.prepend(Object.assign(document.createElement('button'), { type: 'button', className: 'sheet__x', ariaLabel: '닫기', innerHTML: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>' }));
  d.querySelector('.sheet__x')?.setAttribute('data-close', '');
  document.body.append(d);
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('close', () => setTimeout(() => d.remove(), 50));
  d.showModal(); return d;
}
export const ask = (title, text, ok = '확인', danger = false) => new Promise(res => {
  const d = sheet(html`<h2>${title}</h2><p class="muted">${text}</p><div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn ${danger ? 'btn--bad' : 'btn--main'}" type="button" data-ok>${ok}</button></div>`);
  let v = false; $('[data-ok]', d).onclick = () => { v = true; d.close(); }; d.addEventListener('close', () => res(v));
});

// 대표 사진은 관리자 주소로 나중에 채운다(비공개 차량도 보이게)
export function fillCovers(box, vehicles) {
  const M = new Map(vehicles.map(v => [v.id, v]));
  $$('img[data-cover]', box).forEach(img => {
    const v = M.get(img.dataset.cover);
    if (v) fillCover(img, v);
  });
}
async function fillCover(img, v) {
  const show = async mid => {
    for (const size of ['s', 'm', 'l']) {
      const url = await api.adminUrl(mediaPath(v.id, mid, size)).catch(() => '');
      if (!img.isConnected) return true;
      if (!url) continue;
      try {
        img.src = url;
        await img.decode();
        return true;
      } catch { img.removeAttribute('src'); }
    }
    return false;
  };
  const mid = v.cover?.mid;
  if ((mid && await show(mid)) || !img.isConnected) return;
  // 대표 번호가 예전 사진을 가리키거나 비어 있으면, 같은 매물의 등록 사진만 확인한다.
  try {
    const f = await fs();
    const ref = f.collection(f.db, 'vehicles', v.id, 'vehicleMedia');
    const media = await f.getDocs(demo ? ref : f.query(ref, f.orderBy('order'), f.limit(4)));
    for (const photo of media.docs) if (photo.id !== mid && await show(photo.id)) return;
  } catch {}
  if (img.isConnected) img.replaceWith(Object.assign(document.createElement('span'), { className: 'noimg', textContent: '사진을 불러오지 못함' }));
}
export const coverImg = v => v.cover?.mid || v.photoCount > 0
  ? html`<img data-cover="${v.id}" alt="" decoding="async">`
  : html`<span class="noimg">사진 없음</span>`;

// 진행 중 버튼 잠금
// 매물 등록 단계: 사진이 맨 앞. 사진 화면·새 차량 첫 화면·정보 채우기가 같은 줄을 쓴다
export const REG = ['차량', '가격·배터리', '이력', '법정 게재', '소개'];
// 캡슐 단계 메뉴: 한 캡슐 안에 6단계. 지금 단계만 네이비로 넓어지며 이름이 보이고, 나머지는 아이콘만(이름은 aria-label)
const SI = [
  '<rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10" r="1.4"/><path d="M4.5 17l4.5-4.5 3 3 2.5-2.5 5 5"/>',
  '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2"/><path d="M3.8 10.5h6.3M20.2 10.5h-6.3M12 14v6.3"/>',
  '<rect x="2.8" y="7" width="16.4" height="10" rx="2.6"/><path d="M21.4 10.4v3.2M11.8 9.2l-2.2 3.2h3l-2.2 3.2"/>',
  '<path d="M12.6 20.5H7.2a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2h7.2a2 2 0 0 1 2 2V10M8.4 8h5M8.4 11.5h3"/><circle cx="16.8" cy="16.6" r="3.9"/><path d="M16.8 14.8v1.9l1.3.9"/>',
  '<path d="M12 3.4l7 2.5v5.2c0 4.4-2.9 7.5-7 9.5-4.1-2-7-5.1-7-9.5V5.9z"/><path d="M8.9 12l2.2 2.2 4-4.2"/>',
  '<rect x="5.2" y="3.5" width="13.6" height="17" rx="2.6"/><path d="M8.8 8.4h6.4M8.8 12h6.4M8.8 15.6h3.6"/>',
];
const sic = i => raw(`<svg class="cap__ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SI[i]}</svg>`);
const STEPS = ['사진', ...REG];
// cur: 0 = 사진, 1~5 = 정보 화면. item(i)로 칸마다 주소·속성·배지를 바꿀 수 있다(정보 채우기 화면)
// 단계 전환 효과: 직전 단계를 기억했다가, 화면이 바뀌면 캡슐은 이전 칸에서 새 칸으로 넓어지고 내용은 가는 방향으로 밀려 들어온다
let prevStep = -1;
addEventListener('hashchange', () => { if (!/^#\/(new|car\/[^/]+\/(photos|edit))/.test(location.hash)) prevStep = -1; });
export const stepSeen = i => { prevStep = i; };
export const regCap = (cur, item) => {
  const from = prevStep, move = from >= 0 && from !== cur; prevStep = cur;
  if (move) requestAnimationFrame(() => requestAnimationFrame(() => { const nav = document.querySelector('.cap[data-to]'); if (!nav) return; [...nav.children].forEach((a, i) => a.setAttribute('aria-current', i === +nav.dataset.to)); nav.removeAttribute('data-to'); }));
  return html`<nav class="cap" aria-label="등록 단계" ${raw(move ? `data-to="${cur}" data-dir="${cur > from ? 'fwd' : 'back'}"` : '')}>${STEPS.map((n, i) => { const x = item(i); return html`<a href="${x.href}" ${raw(x.attr || '')} aria-label="${n}" aria-current="${i === (move ? from : cur)}">${sic(i)}<b>${n}</b>${x.badge != null ? html`<em ${x.badge ? '' : 'hidden'}>${x.badge}</em>` : ''}</a>`; })}</nav>`;
};
export const regSteps = (vid, cur = -1) => regCap(cur + 1, i => ({ href: !i ? (vid ? `#/car/${vid}/photos` : '#/new') : vid ? `#/car/${vid}/edit/${i - 1}` : `#/new/info/${i - 1}` }));
export const stepN = n => html`<span class="bar__n" id="barN">${n} / ${STEPS.length}</span>`;
export const stepTag = n => html`<i class="steptag">STEP 0${n}</i>`;
export async function busy(btn, label, fn) { const t = btn.innerHTML; btn.disabled = true; btn.textContent = label; try { return await fn(); } finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = t; } } }
