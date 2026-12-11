// 고객용 차량 상세. 공유 링크, 추천 링크, 관리자 미리보기가 모두 이 컴포넌트를 쓴다.
import { html, set, safeUrl, telHref, copyText, toast } from './util.js';
import { fullName } from './model.js';
import { demo } from './demo-flag.js';
import { emulator } from './firebase.js';
import { firebaseConfig } from '../config.js';
import { renderSnap } from './cardetail.js';

const para = t => String(t || '').split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => html`<p>${s}</p>`);
const row = (k, v, cls = '') => v === '' || v == null ? '' : html`<div class="${cls}"><dt>${k}</dt><dd>${v}</dd></div>`;

export function contactLinks(dealer, home = {}) {
  const d = dealer || {}, mode = home.ctaMode || 'both';
  let tel = telHref(d.phone), kakao = safeUrl(d.kakao);
  // 설정한 상담 방식의 연락처가 없으면 남은 연락처를 쓴다
  if (mode === 'phone' && tel) kakao = ''; if (mode === 'kakao' && kakao) tel = '';
  return { tel, kakao, phone: d.phone };
}
export function dealerBlock(d, home, opt = {}) {
  if (!d || !d.name) return '';
  const c = contactLinks(d, home);
  const sns = [['유튜브', d.youtube], ['인스타그램', d.instagram], ['SNS', d.otherSns]].filter(x => safeUrl(x[1]));
  return html`<section class="dealer" aria-labelledby="dealerT">
    ${d.photoUrl ? html`<img class="dealer__photo" src="${d.photoUrl}" alt="${d.name}" loading="lazy" width="112" height="112">` : ''}
    <div class="dealer__body">
      <h2 id="dealerT">${d.name}${d.title ? html` <small>${d.title}</small>` : ''}</h2>
      ${d.specialty ? html`<p class="dealer__sp">${d.specialty}</p>` : ''}
      ${d.intro ? html`<div class="dealer__intro">${para(d.intro)}</div>` : ''}
      <dl class="rows">${row('전시장', d.address)}${row('상담 시간', d.hours)}</dl>
      ${sns.length ? html`<p class="dealer__sns">${sns.map(([n, u]) => html`<a href="${safeUrl(u)}" target="_blank" rel="noopener">${n}</a>`)}</p>` : ''}
      ${opt.cta && (c.tel || c.kakao) ? html`${opt.note ? html`<p class="dealer__note">${opt.note}</p>` : ''}<p class="dealer__cta">${c.tel ? html`<a class="btn btn--line" href="${c.tel}">전화 상담</a>` : ''}${c.kakao ? html`<a class="btn btn--line" href="${c.kakao}" target="_blank" rel="noopener">카카오톡 상담</a>` : ''}</p>` : ''}
    </div></section>`;
}
export function sellerRows(d) {
  if (!d) return '';
  return html`${row('매매상사', d.company)}${row('상사 주소', d.companyAddress)}${row('상사 전화', d.companyPhone)}${row('종사원', [d.name, d.employeeNo && `사원증 ${d.employeeNo}`].filter(Boolean).join(', '))}${row('사업자 정보', d.bizInfo)}${row('광고 정보', d.adInfo)}`;
}

// 링크 미리보기(카카오톡 등)용 공유 주소. 운영에서는 서버 함수 share가 차량 제목·가격·사진을 담아 준 뒤 상세로 보낸다
export const carShareUrl = (id, fallback) => !demo && !emulator && firebaseConfig.projectId && id ? `https://asia-northeast3-${firebaseConfig.projectId}.cloudfunctions.net/share?id=${encodeURIComponent(id)}` : fallback;
/* 판매 중·계약 진행 차량은 주제별 화면 전환 상세(cardetail.js), 판매 완료는 안내 화면 */
export function renderDetail(root, data, opt = {}) {
  if (data.vehicle.status === 'sold') return renderSold(root, data.vehicle);
  return renderSnap(root, data, opt);
}

const others = title => html`<section class="rels" id="others" hidden><h2>${title}</h2><div class="rels__list"></div></section>`;
function renderSold(root, v) {
  set(root, html`<article class="detail detail--sold"><div class="soldbox">
    <span class="st st--sold">판매 완료</span><h1>${fullName(v)}</h1>
    <p>판매가 완료된 차량입니다. 관심 가져주셔서 감사합니다.</p>
    <a class="btn btn--main" href="../cars/">판매 중인 다른 차량 보기</a> <a class="btn btn--line" href="../contact/?type=want">비슷한 차 추천 요청</a></div>
    ${others('지금 구매할 수 있는 차량')}</article>`);
}
export function renderMissing(root, msg = '공개되지 않았거나 삭제된 차량입니다.', retry = false) {
  set(root, html`<article class="detail detail--sold"><div class="soldbox"><h1>차량을 볼 수 없습니다</h1><p>${msg}</p>
    ${retry ? html`<button class="btn btn--main" type="button" onclick="location.reload()">다시 시도</button>` : html`<a class="btn btn--main" href="../cars/">판매 중인 차량 보기</a>`}</div>
    ${others('지금 구매할 수 있는 차량')}</article>`);
}
export async function shareLink(title, url) {
  if (demo) return toast('예시 미리보기에서는 공유하지 않습니다');
  if (navigator.share) { try { await navigator.share({ title, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  toast(await copyText(url) ? '링크를 복사했습니다' : `복사하지 못했습니다. 주소: ${url}`);
}
