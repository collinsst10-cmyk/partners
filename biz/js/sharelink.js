// 출처 링크(v4.36): 대표가 고객에게 보내는 링크에 '어디로 보냈는지'(?s=kakao 등)를 붙인다.
// 고객 화면(js/core/track.js readSrc)이 이 표시를 읽어 상담·가입·구매를 그 경로 성과로 센다. 이름·연락처는 붙이지 않는다
import { html, $, toast, copyText } from '../../js/core/util.js';
import { SHARE_SRC } from '../../js/core/track.js';
import { sheet } from './ui.js';

// 자주 보내는 화면(유튜브 설명란·카카오톡 프로필·문자에 그대로 붙인다)
export const PAGES = [['', '홈'], ['cars/', '매물 목록'], ['find/', '맞춤 차량 찾기'], ['sell/', '내 차 판매']];
const KEY = 'biz-share-src';
export const taggedUrl = (path, s) => { const u = new URL(`../${path}`, location.href); if (s) u.searchParams.set('s', s); return u.href; };

// car: { path, title, text } 이면 그 차량 링크, 없으면 화면 고르기
export function shareLink(car) {
  let s = localStorage.getItem(KEY) || 'kakao'; if (!SHARE_SRC[s]) s = 'kakao';
  let path = car?.path ?? '';
  const seg = (name, rows, cur, n) => html`<div class="segs segs--${n}">${rows.map(([k, l]) => html`<label><input type="radio" name="${name}" value="${k}" ${k === cur ? 'checked' : ''}><span>${l}</span></label>`)}</div>`;
  const d = sheet(html`<h2>${car ? '차량 링크 보내기' : '출처 링크 만들기'}</h2>
    ${car ? html`<p class="muted shl__car">${car.title}</p>` : html`<p class="f-l">보낼 화면</p>${seg('pg', PAGES, path, 2)}`}
    <p class="f-l">보낼 곳</p>${seg('ch', Object.entries(SHARE_SRC).filter(([k]) => k !== 'daangn'), s, 3)}
    <p class="shl__url" id="shlUrl"></p>
    <p class="muted shl__note">이 링크로 들어온 방문·상담·가입·구매가 고른 곳의 성과로 집계돼요.</p>
    <div class="sheet__btns"><button class="btn" type="button" data-copy>복사</button><button class="btn btn--main" type="button" data-send>보내기</button></div>`);
  d.classList.add('shl');
  const url = () => taggedUrl(path, s), show = () => { $('#shlUrl', d).textContent = url(); };
  d.addEventListener('change', e => { if (e.target.name === 'ch') { s = e.target.value; localStorage.setItem(KEY, s); } if (e.target.name === 'pg') path = e.target.value; show(); });
  const body = () => car?.text ? `${car.text}\n${url()}` : url();
  $('[data-copy]', d).onclick = async () => { await copyText(body()); toast('링크를 복사했습니다'); d.close(); };
  $('[data-send]', d).onclick = async () => {
    if (navigator.share) { try { await navigator.share({ title: car?.title || 'PARTNERS', text: car?.text || '', url: url() }); d.close(); } catch {} }
    else { await copyText(body()); toast('링크를 복사했습니다'); d.close(); }
  };
  show(); return d;
}
