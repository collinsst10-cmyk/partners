// 차량 비교(2~3대)와 관심 목록 공유. 주소에 차량 번호만 담고 개인정보는 담지 않는다
import { $, set, html, man, km, toast } from '../core/util.js';
import { configured } from '../core/firebase.js';
import * as api from '../core/public-api.js';
import * as S from '../core/suite-api.js';
import { STATUS, HV, HW, AP, fullName } from '../core/model.js';
import { askSheet } from '../core/asksheet.js';
import { shareLink } from '../core/detail.js';
import { wish, compare, to } from '../core/site.js';
import { track } from '../core/track.js';
import { monthlyGuess, guessNote, loanTerms } from '../core/calc.js';

let LT = loanTerms(), D = null;

const unk = html`<span class="unk">미확인</span>`;
const U = (map, x) => !x || x === 'unknown' ? unk : map[x] || x;
const okN = x => x !== '' && x != null && Number.isFinite(+x);
// 예상 총구매 비용: 관리자가 취득세율·이전 등록 비용을 입력한 경우에만(수수료는 입력한 값만 더한다)
const total = v => okN(D?.taxRate) && okN(D?.reg) && v.price > 0 ? Math.round(v.price * (1 + D.taxRate / 100) + +D.reg + (okN(D.fee) ? +D.fee : 0)) : null;
// 할부: 관리자가 금리를 실제로 확인한 날(rateAt)이 있을 때만 보인다
const monthly = v => D?.rateAt ? monthlyGuess(v.price, LT) : null;
// [항목, 보이는 값, 같은지 비교할 값]
export const ROWS = [
  ['판매 가격', v => html`<b>${man(v.price)}</b>`, v => v.price], ['판매 상태', v => STATUS[v.status], v => v.status],
  ['연식 · 주행거리', v => `${v.year}년 · ${km(v.km)}`, v => `${v.year}|${v.km}`], ['구동 방식', v => v.drive || unk, v => v.drive],
  ['사고 이력', v => U(HV, v.condition.accident.v), v => v.condition.accident.v], ['침수 이력', v => U(HV, v.condition.flood.v), v => v.condition.flood.v],
  ['배터리 SOH', v => v.ev.soh != null ? `${v.ev.soh}%` : unk, v => v.ev.soh], ['하드웨어', v => U(HW, v.tesla.hw), v => v.tesla.hw], ['EAP · FSD', v => U(AP, v.tesla.ap), v => v.tesla.ap],
  ['보증', v => v.ev.warranty || unk, v => v.ev.warranty],
  ['예상 총구매 비용', v => { const t = total(v); return t ? html`약 ${t.toLocaleString()}만원<small>취득세·이전 등록 포함</small>` : unk; }, v => total(v)],
  ['예상 월 납입', v => { const m = monthly(v); return m ? html`${m.toLocaleString()}만원<small>${guessNote(LT)}</small>` : unk; }, v => monthly(v)],
  ['외장 / 내장', v => `${v.extColor || '-'} / ${v.intColor || '-'}`, v => v.extColor + v.intColor], ['주요 옵션', v => v.condition.options || '-', v => v.condition.options], ['대표 한마디', v => v.dealerNote || '-', v => v.dealerNote],
];
export default async function (root, { home, dealer }) {
  const q = new URLSearchParams(location.search), list = q.get('view') === 'list';
  const ids = (q.get('ids') || '').split(',').filter(x => /^[a-z0-9]{6,40}$/.test(x)).slice(0, list ? 30 : 3), use = ids.length ? ids : list ? wish.list() : compare.list().slice(0, 3);
  const cars = configured && use.length ? await S.getVehicles(use) : [];
  if (configured) { D = await api.getCost().catch(() => null); LT = loanTerms(D); }
  const t = list ? '관심 차량' : '차량 비교', gone = use.length - cars.length;
  // 스마트폰은 기본 2대를 나란히 본다. 3대면 위의 차량 버튼으로 바꿔 본다
  const narrow = matchMedia('(max-width:600px)'); let onlyDiff = false, show = cars.map((_, i) => i).slice(0, narrow.matches ? 2 : 3);
  const share = () => { track('share', { page: 'compare', n: cars.length }); shareLink(`${t} | ${home.brandName}`, `${to('compare/')}?ids=${cars.map(c => c.id).join(',')}${list ? '&view=list' : ''}`); };
  const none = (title, sub) => html`<section class="pg"><div class="empty"><b>${title}</b>${sub}<br><a class="btn btn--light" href="${to('cars/')}">차량 둘러보기</a></div></section>`;
  document.title = `${t} | ${home.brandName}`;
  if (!cars.length) return set(root, none(list ? '담아 둔 관심 차량이 없습니다' : '비교할 차량이 없습니다', list ? '차량에서 하트를 눌러 담아 보세요.' : '차량 목록에서 비교 담기를 눌러 주세요.'));
  if (!list && cars.length < 2) return set(root, none('비교할 차량이 한 대뿐입니다', gone ? '다른 차량은 판매 목록에서 내려갔습니다.' : '한 대를 더 담아 주세요.'));
  const pic = v => html`<img src="${api.urls(v.id, v.cover.mid).s}" alt="${fullName(v)}" width="480" height="360" loading="lazy">`;
  const draw = () => {
    if (list) return set(root, html`<section class="pg"><div class="pg__head"><h1>관심 차량 ${cars.length}대</h1><p class="muted">가격과 판매 상태는 지금 기준입니다. 관심 목록은 이 기기에만 저장됩니다.</p></div>
      <div class="wl">${cars.map(v => html`<a class="mini" href="${to('car/?id=' + v.id)}">${pic(v)}<span><span class="st st--${v.status}">${STATUS[v.status]}</span><b>${fullName(v)}</b><small>${v.year}년, ${km(v.km)}</small><em>${v.status === 'sold' ? '판매 완료' : man(v.price)}</em></span></a>`)}</div>${gone > 0 ? html`<p class="muted">${gone}대는 판매 목록에서 내려갔습니다.</p>` : ''}
      <div class="fact">${cars.filter(v => v.status !== 'sold').length > 1 ? html`<a class="btn btn--line" href="${to('compare/?ids=' + cars.filter(v => v.status !== 'sold').slice(0, 3).map(c => c.id).join(','))}">앞의 ${Math.min(3, cars.length)}대 비교</a>` : ''}<button class="btn btn--light" type="button" data-share>목록 공유</button></div></section>`);
    const vs = show.map(i => cars[i]);
    const rows = ROWS.map(([l, fn, key]) => ({ l, fn, diff: new Set(vs.map(v => String(key(v) ?? ''))).size > 1 })).filter(r => !onlyDiff || r.diff);
    set(root, html`<section class="pg pg--cmp"><div class="pg__head"><h1>차량 비교</h1><label class="cmpdiff"><input type="checkbox" ${onlyDiff ? html`checked` : ''} id="od"> 다른 항목만</label></div>
      ${cars.length > vs.length ? html`<div class="cmpsw" role="group" aria-label="비교할 2대 고르기">${cars.map((v, i) => html`<button type="button" data-sw="${i}" aria-pressed="${show.includes(i)}">${v.model}${v.trim ? ' ' + v.trim : ''}</button>`)}</div>` : ''}
      <div class="cmpg" style="--n:${vs.length}"><div class="cmpg__head">${vs.map(v => html`<a href="${to('car/?id=' + v.id)}"><span class="cmpg__img">${pic(v)}</span><b>${fullName(v)}</b><em>${v.status === 'sold' ? '판매 완료' : man(v.price)}</em></a>`)}</div>
        ${rows.map(r => html`<div class="cmpg__row ${r.diff ? 'is-diff' : 'is-same'}"><h2>${r.l}${r.diff ? html`<span class="sr"> (차이 있음)</span>` : ''}</h2>${r.diff ? html`<div>${vs.map(v => html`<p>${r.fn(v)}</p>`)}</div>` : html`<p class="cmpg__same">${r.fn(vs[0])}</p>`}</div>`)}</div>
      <p class="muted">‘미확인’은 아직 확인하지 않은 항목입니다.${gone > 0 ? ` ${gone}대는 판매 목록에서 내려갔습니다.` : ''}</p>
      <div class="cmpask"><p>어떤 차량이 더 좋을까요?</p><button type="button" class="wv__askbtn" data-ask>대표에게 추천받기</button><button type="button" class="wv__share" data-share>비교 결과 공유</button></div></section>`);
  };
  draw(); if (!list) track('compare', { page: 'compare', n: cars.length });
  root.addEventListener('change', e => { if (e.target.id === 'od') { onlyDiff = e.target.checked; draw(); $('#od').focus(); } });
  root.addEventListener('click', e => {
    if (e.target.closest('[data-share]')) return share();
    if (e.target.closest('[data-ask]')) return askSheet(cars, { dealer, home }, 'compare', show.map(i => cars[i].id));
    const sw = e.target.closest('[data-sw]'); if (!sw) return; const i = +sw.dataset.sw;
    // 고르지 않은 차를 누르면 먼저 고른 차와 바꾼다
    if (!show.includes(i)) { show = [show[1], i]; draw(); root.querySelector(`[data-sw="${i}"]`)?.focus(); }
  });
  narrow.onchange = () => { show = cars.map((_, i) => i).slice(0, narrow.matches ? 2 : 3); if (!list) draw(); };
}
