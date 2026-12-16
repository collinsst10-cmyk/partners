// 차량 비교(2~3대)와 관심 목록 공유. 주소에 차량 번호만 담고 개인정보는 담지 않는다
import { $, set, html, raw, man, km, toast } from '../core/util.js';
import { configured } from '../core/firebase.js';
import * as api from '../core/public-api.js';
import * as S from '../core/suite-api.js';
import { STATUS, HV, HW, AP, fullName, confirmedOptions } from '../core/model.js';
import { rankOptions, optArt, OI, OI_OF } from '../core/options.js';
import { askSheet } from '../core/asksheet.js';
import { shareLink } from '../core/detail.js';
import { wish, compare, to, setNavBack } from '../core/site.js';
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
// 주제별 화면(한 화면 한 주제). 행 = [항목, 보이는 값, 같은지 비교할 값, 유리한 쪽(1 큰 값, -1 작은 값)]
const hwN = x => ({ 'HW2.5': 2.5, HW3: 3, HW4: 4 })[x];
export const GROUPS = [
  ['가격 · 조건', [
    ['예상 총비용', v => { const t = total(v); return t ? html`약 ${t.toLocaleString()}만원<small>취득세·등록 포함</small>` : unk; }, v => total(v), -1],
    ['예상 월 납입', v => { const m = monthly(v); return m ? html`${m.toLocaleString()}만원<small>${guessNote(LT)}</small>` : unk; }, v => monthly(v), -1],
    ['판매 상태', v => STATUS[v.status], v => v.status], ['보증', v => v.ev.warranty || unk, v => v.ev.warranty]]],
  ['배터리 · 주행', [
    ['배터리 SOH', v => v.ev.soh != null ? `${v.ev.soh}%` : unk, v => v.ev.soh, 1], ['연식', v => v.year ? `${v.year}년` : unk, v => v.year, 1],
    ['주행거리', v => v.km != null ? km(v.km) : unk, v => v.km, -1], ['구동 방식', v => v.drive || unk, v => v.drive],
    ['하드웨어', v => U(HW, v.tesla.hw), v => v.tesla.hw, 1, hwN], ['EAP · FSD', v => U(AP, v.tesla.ap), v => v.tesla.ap]]],
  ['옵션 · 이력', [
    ['사고 이력', v => U(HV, v.condition.accident.v), v => v.condition.accident.v], ['침수 이력', v => U(HV, v.condition.flood.v), v => v.condition.flood.v],
    ['외장 / 내장', v => `${v.extColor || '-'} / ${v.intColor || '-'}`, v => v.extColor || v.intColor ? `${v.extColor}/${v.intColor}` : null]]],
];
// 숫자로 비교할 수 있는 항목만 더 유리한 차를 고른다(모두 값이 있고 하나만 최고일 때)
// 주요 옵션 비교(옵션 · 이력 화면 맨 위): 이 차에만 있는 옵션은 사진 타일, 모두 있는 옵션은 회색 목록
// 하드웨어·EAP·FSD는 배터리 · 주행 화면 행에서 비교하므로 뺀다
const OPT_SKIP = new Set(['hw3', 'hw4', 'hw25', 'eap', 'fsd', 'basic']), OPT_MAX = 4;
const optsOf = v => rankOptions(confirmedOptions(v)).filter(o => !OPT_SKIP.has(o.key)).map(o => ({ ...o, id: o.key || o.name }));
const oic = k => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${OI[OI_OF[k] || 'dot']}</svg>`);
const tile = o => { const img = optArt(o.key); return html`<li><figure>${img ? html`<img src="${img}" alt="" loading="lazy" decoding="async">` : html`<i>${oic(o.key)}</i>`}</figure><span>${o.name}</span></li>`; };
function optCmp(vs, onlyDiff, open) {
  const ls = vs.map(optsOf); if (!ls.some(l => l.length)) return null;
  const inAll = id => ls.every(l => l.some(o => o.id === id)), same = ls[0].filter(o => inAll(o.id)), only = ls.map(l => l.filter(o => !inAll(o.id)));
  if (onlyDiff && !only.some(l => l.length)) return null;
  const cnt = only.map(l => l.length), top = Math.max(...cnt), win = cnt.filter(c => c === top).length === 1 ? cnt.indexOf(top) : -1, art = ls.flat().some(o => optArt(o.key));
  const more = only.some(l => l.length > OPT_MAX);
  return html`<div class="cmpo">
    <div class="cmpo__hd">${vs.length === 2 ? html`<b class="${win === 0 ? 'is-win' : ''}">${cnt[0]}개</b><h3>${vs.length === 2 ? '이 차에만 있는 옵션' : ''}</h3><b class="${win === 1 ? 'is-win' : ''}">${cnt[1]}개</b>` : html`<h3>이 차에만 있는 옵션</h3>`}</div>
    <div class="cmpo__cols">${only.map(l => html`<ul class="cmpo__col">${l.length ? (open ? l : l.slice(0, OPT_MAX)).map(tile) : html`<li class="cmpo__no">없음</li>`}</ul>`)}</div>
    ${more ? html`<button type="button" class="cmpo__more" data-optmore>${open ? '접기' : `옵션 ${Math.max(...cnt) - OPT_MAX}개 더 보기`}</button>` : ''}
    ${!onlyDiff && same.length ? html`<div class="cmpo__same"><h3>${vs.length === 2 ? '두 차 모두' : '모든 차'} <em>${same.length}개</em></h3><ul>${same.map(o => html`<li>${o.name}</li>`)}</ul></div>` : ''}
    ${art ? html`<small class="cmpo__ref">이미지는 참고용</small>` : ''}</div>`;
}
// 모든 차에서 값이 비어 있는 항목은 보이지 않는다(빈 칸 나열 금지)
const blank = x => x == null || x === '' || x === 'unknown' || Number.isNaN(x);
const best = (vs, key, dir, num = x => x) => {
  if (!dir) return -1; const n = vs.map(v => { const x = num(key(v)); return okN(x) ? +x : null; });
  if (n.some(x => x == null)) return -1; const top = dir > 0 ? Math.max(...n) : Math.min(...n);
  return n.filter(x => x === top).length === 1 ? n.indexOf(top) : -1;
};
export default async function (root, { home, dealer }) {
  const q = new URLSearchParams(location.search), list = q.get('view') === 'list';
  const ids = (q.get('ids') || '').split(',').filter(x => /^[a-z0-9]{6,40}$/.test(x)).slice(0, list ? 30 : 3), use = ids.length ? ids : list ? wish.list() : compare.list().slice(0, 3);
  const cars = configured && use.length ? await S.getVehicles(use) : [];
  if (configured) { D = await api.getCost().catch(() => null); LT = loanTerms(D); }
  const t = list ? '관심 차량' : '차량 비교', gone = use.length - cars.length;
  // 스마트폰은 2대를 나란히 본다(관심차량에서 2대를 골라 들어온다). 3대 공유 링크는 앞의 2대
  const narrow = matchMedia('(max-width:600px)'); let onlyDiff = false, optOpen = false, show = cars.map((_, i) => i).slice(0, narrow.matches ? 2 : 3);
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
    const vs = show.map(i => cars[i]), n = vs.length;
    const secs = GROUPS.map(([g, rs]) => [g, rs.map(([l, fn, key, dir, num]) => ({ l, fn, diff: new Set(vs.map(v => String(key(v) ?? ''))).size > 1, win: best(vs, key, dir, num), empty: vs.every(v => blank(key(v))) })).filter(r => !r.empty && (!onlyDiff || r.diff))]).map(([g, rs]) => [g, rs, g.startsWith('옵션') ? optCmp(vs, onlyDiff, optOpen) : null]).filter(([, rs, ox]) => rs.length || ox);
    const pwin = best(vs.filter(v => v.status !== 'sold').length === n ? vs : [], v => v.price, -1);
    const cell = (r, v, i) => html`<p class="${i === r.win ? 'is-win' : ''}">${r.fn(v)}${i === r.win ? html`<span class="sr"> (더 유리)</span>` : ''}</p>`;
    const row = r => html`<div class="cmpr ${r.diff ? 'is-diff' : 'is-same'}">${n === 2 ? html`${cell(r, vs[0], 0)}<h3>${r.l}</h3>${cell(r, vs[1], 1)}` : html`<h3>${r.l}</h3>${vs.map((v, i) => cell(r, v, i))}`}</div>`;
    const ask = html`<div class="cmpx__act"><button type="button" class="cmpx__ask" data-ask>대표에게 묻기</button><button type="button" class="cmpx__share" data-share>비교 공유</button></div>`;
    set(root, html`<section class="pg pg--cmp cmpx" style="--n:${n}">
      <div class="cmpx__bar"><h1>차량 비교</h1>
        <button type="button" class="cmpx__tg" role="switch" aria-checked="${onlyDiff}" id="od">다른 항목만<i aria-hidden="true"></i></button></div>
      <div class="cmpx__cars">${vs.map((v, i) => html`<a href="${to('car/?id=' + v.id)}"><span class="cmpx__img">${pic(v)}</span><span><b>${v.model}${v.trim ? html`<br>${v.trim}` : ''}</b><em class="${i === pwin ? 'is-win' : ''}">${v.status === 'sold' ? '판매 완료' : man(v.price).replace('만원', '만')}${i === pwin ? html`<span class="sr"> (더 낮은 가격)</span>` : ''}</em></span></a>`)}</div>
      ${secs.length > 1 ? html`<div class="cmpx__tabs" role="tablist" style="--t:${secs.length}">${secs.map(([g, rs], k) => html`<button type="button" role="tab" data-go="${k}" aria-selected="${String(k === 0)}">${g.replace(' · ', '·')}${onlyDiff && rs.length ? html`<small>${rs.length}</small>` : ''}</button>`)}</div>` : ''}
      <div class="cmpx__scr">${secs.length ? secs.map(([g, rs, ox], k) => html`<div class="cmpx__sec" id="cs${k}" aria-label="${g}">
          ${ox || ''}${rs.map(row)}
          ${k === 0 && gone > 0 ? html`<p class="cmpx__leg">${gone}대는 판매 목록에서 내려갔습니다</p>` : ''}
          ${k === secs.length - 1 ? ask : html`<button type="button" class="cmpx__next" data-go="${k + 1}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>${secs[k + 1][0]}</button>`}</div>`)
        : html`<div class="cmpx__sec"><p class="cmpx__none">두 차량의 항목이 모두 같습니다.</p>${ask}</div>`}</div></section>`);
    // 지금 보는 섹션을 위 탭에 표시(스마트폰은 안쪽 스크롤, PC는 창 스크롤)
    const sc = $('.cmpx__scr', root), tabs = [...root.querySelectorAll('.cmpx__tabs [data-go]')];
    if (tabs.length) { const mark = () => { const top = (tabs[0].getBoundingClientRect().bottom) + 120; let k = 0; root.querySelectorAll('.cmpx__sec').forEach((s, i) => { if (s.getBoundingClientRect().top <= top) k = i; }); const inner = sc.scrollHeight > sc.clientHeight + 2; if (inner ? sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2 : scrollY > 0 && innerHeight + scrollY >= document.documentElement.scrollHeight - 2) k = tabs.length - 1; tabs.forEach((t, i) => t.setAttribute('aria-selected', i === k)); };
      sc.addEventListener("scroll", mark, { passive: true }); onscroll = mark; mark(); }
  };
  draw(); if (!list) track('compare', { page: 'compare', n: cars.length });
  // 헤더 뒤로: 온 곳으로, 바로 열었으면 관심차량으로
  setNavBack(() => document.referrer.startsWith(location.origin) && history.length > 1 ? history.back() : location.assign(to('cars/?wish=1')));
  root.addEventListener('click', e => {
    if (e.target.closest('[data-optmore]')) { const k = $('.cmpx__scr', root)?.scrollTop; optOpen = !optOpen; draw(); const sc = $('.cmpx__scr', root); if (sc) sc.scrollTop = k; return; }
    if (e.target.closest('#od')) { onlyDiff = !onlyDiff; draw(); return $('#od').focus(); }

    const nx = e.target.closest('[data-go]'); if (nx) return $('#cs' + nx.dataset.go)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (e.target.closest('[data-share]')) return share();
    if (e.target.closest('[data-ask]')) return askSheet(cars, { dealer, home }, 'compare', show.map(i => cars[i].id));
  });
  narrow.onchange = () => { show = cars.map((_, i) => i).slice(0, narrow.matches ? 2 : 3); if (!list) draw(); };
}
