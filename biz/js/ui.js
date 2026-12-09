// PARTNERS Business 공통 화면 부품
import { html, raw, set, $, $$, toMs } from '../../js/core/util.js';
import { STATUS } from '../../js/core/model.js';
import * as api from '../../admin/js/api.js';

const P = {
  today: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/>',
  talk: '<path d="M4 5h16v11H9l-5 4z"/>',
  cars: '<path d="M3 15.5V12l2.2-5h13.6l2.2 5v3.5"/><path d="M3 15.5h18v2H3z"/><circle cx="7" cy="15.5" r="1.4"/><circle cx="17" cy="15.5" r="1.4"/>',
  shoot: '<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13.2" r="3.4"/>',
  reg: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4"/><path d="M12 10.5v6M9 13.5h6"/>',
  stats: '<path d="M5 20V11M12 20V5M19 20v-6"/>',
  back: '<path d="M15 5 8 12l7 7"/>',
  call: '<path d="M6.5 3.5 9.5 3l1.5 4.5-2.2 1.4a11 11 0 0 0 6.3 6.3l1.4-2.2L21 14.5l-.5 3A2.5 2.5 0 0 1 18 20 15 15 0 0 1 4 6a2.5 2.5 0 0 1 2.5-2.5z"/>',
  sms: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 10h8"/>',
  share: '<path d="M12 4v11M7.5 8.5 12 4l4.5 4.5"/><path d="M5 13v6h14v-6"/>',
  send: '<path d="M4 12 20 4l-6 16-3-7z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  tesla: '<path d="M2.6 4.6C8.2 2.3 15.8 2.3 21.4 4.6L20.9 5.6C15.5 3.6 8.5 3.6 3.1 5.6ZM3.3 6.5C5.6 5.7 8.2 5.3 10.4 5.3L12 8.1 13.6 5.3C15.8 5.3 18.4 5.7 20.7 6.5 19.6 6.9 18.6 7.7 18 8.7 16.8 8.1 15.4 7.9 14.2 8L12 21.6 9.8 8C8.6 7.9 7.2 8.1 6 8.7 5.4 7.7 4.4 6.9 3.3 6.5Z"/>',
};
export const ic = n => raw(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`);

// 상단 막대: 제목, 뒤로, 오른쪽 버튼
// 첫 화면(탭)은 고객 사이트처럼 PARTNERS 글자 로고 + 큰 제목, 하위 화면은 뒤로 + 제목
export const bar = (title, { back, right } = {}) => back
  ? html`<header class="bar"><a class="bar__btn" href="${back}" aria-label="뒤로">${ic('back')}</a><h1 class="bar__t">${title}</h1>${right || html`<span class="bar__sp"></span>`}</header>`
  : html`<header class="bar bar--top"><span class="wordmark">PARTNERS<small>BUSINESS</small></span>${right || ''}</header><h1 class="title">${title}</h1>`;
export const chip = s => html`<span class="chip chip--${s}">${STATUS[s] || s}</span>`;
export const empty = (t, sub = '') => html`<div class="empty"><b>${t}</b>${sub ? html`<p>${sub}</p>` : ''}</div>`;
export const loading = () => html`<div class="empty"><span class="spin" aria-hidden="true"></span><p>불러오는 중…</p></div>`;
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

// 아래에서 올라오는 시트. 닫히면 지운다
export function sheet(content) {
  const d = document.createElement('dialog'); d.className = 'sheet'; set(d, html`<div class="sheet__in">${content}</div>`); document.body.append(d);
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
  $$('img[data-cover]', box).forEach(img => { const v = M.get(img.dataset.cover), p = v && api.coverUrl(v); if (p) p.then(u => { img.src = u; }).catch(e => { console.error(e); img.dispatchEvent(new Event('error')); }); });
}
// 대표 사진. 주소를 받은 뒤 넣고, 못 불러오면 '사진 없음' 대신 다시 시도 안내를 보인다
export const coverImg = v => v.cover ? html`<img data-cover="${v.id}" alt="" decoding="async" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'noimg',textContent:'사진을 불러오지 못함'}))">` : html`<span class="noimg">사진 없음</span>`;

// 진행 중 버튼 잠금
export async function busy(btn, label, fn) { const t = btn.innerHTML; btn.disabled = true; btn.textContent = label; try { return await fn(); } finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = t; } } }
