// 상담문의: 대표 소개(좌 텍스트·우 캐릭터) → 문자·전화 → 목적별 상담(맞춤 차량·방문·관심차량) → ASK PARTNERS(일반 상담) → 오시는 길·사업자 정보.
// 가격·할부는 차량 상세, 내 차 판매는 하단 전용 메뉴에 있다(여기서는 빼고 기능·데이터는 그대로 둔다).
// 다른 화면에서 상담 종류(type·model)를 담아 들어오면 기존 신청 양식을 아래에 그대로 보인다.
import { $, $$, set, html, raw, man, num, toast, loading } from '../core/util.js';
import * as api from '../core/public-api.js';
import { configured } from '../core/firebase.js';
import { fullName, menuOn } from '../core/model.js';
import { contactLinks } from '../core/detail.js';
import { leadForm } from '../core/leadform.js';
import { openVisit } from '../core/visit-open.js';
import { to, wish, setNavBack, navLeave } from '../core/site.js';
import { onBack } from '../core/back.js';
import * as S from '../core/suite-api.js';
import * as C from '../core/chat.js';
import { monthlyGuess, guessNote, loanTerms, LOAN_MONTHS, findFit } from '../core/calc.js';
import { askSheet as wishAsk } from '../core/asksheet.js';
import { openAsk } from '../core/askgen.js';
import { track } from '../core/track.js';

const T = { buy: '구매 상담', visit: '실차 확인 예약', intent: '구매 의사 전달', want: '희망 매물' };
const svg = p => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`);
const I = {
  // 맞춤 차량 상담: 조건(예산·모델·용도)을 고르는 슬라이더 모양. 자동차 모양 아이콘은 쓰지 않는다
  tune: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  cal: svg('<path d="M8 2v4M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>'),
  wallet: svg('<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>'),
  swap: svg('<path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4"/>'),
  heart: svg('<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>'),
  next: svg('<path d="m9 18 6-6-6-6"/>'),
  sms: svg('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'),
  tel: svg('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>'),
  user: svg('<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'),
  up: svg('<path d="M7 7h10v10M7 17 17 7"/>'),
  spark: svg('<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4M22 5h-4"/>'),
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  pin: svg('<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>'),
  copy: svg('<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>')
};
// 상담 목적: 아이콘, 이름, 문자 기본 문구. 가격·할부·내 차 판매는 여기서 뺐다(차량 상세·하단 전용 메뉴)
const GOALS = {
  pick: [I.tune, '맞춤 차량 상담', '안녕하세요. 테슬라 구매를 고민 중인데 조건에 맞는 차량을 상담받고 싶습니다.'],
  visit: [I.cal, '방문·시승 예약', '안녕하세요. 실제 차량을 확인하고 싶습니다. 방문 가능한 시간이 궁금합니다.'],
  ask: [I.spark, '대표에게 질문하기', '안녕하세요. 궁금한 점이 있어 문의드립니다.']
};
// 맞춤 차량: 예산·모델·용도(차량 찾기와 같은 값). 고르는 일은 실제 판매 중 차량에서 정해진 규칙으로만 한다
const FIT = [
  ['budget', '예산', []],
  ['model', '모델', [['Model 3', 'Model 3'], ['Model Y', 'Model Y'], ['Model S', 'Model S'], ['Model X', 'Model X']]],
  ['purpose', '용도', [['commute', '출퇴근'], ['family', '가족용'], ['trip', '여행·주말'], ['etc', '기타']]]
];
// 예산은 슬라이드바(만원). 많이 찾는 3천~6천만원은 500 단위로 넓게, 그 위(S·X)는 큰 간격으로 좁게. 맨 오른쪽 = 상관없음
const BUD = { vals: [2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 7000, 8000, 10000, 12000] };
BUD.max = BUD.vals.at(-1); BUD.last = BUD.vals.length - 1;
const budAt = v => { const i = BUD.vals.findIndex(x => x >= +v); return i < 0 ? BUD.last : i; };
const budText = b => b ? `${(+b).toLocaleString()}만원 이하` : '상관없음';
const fitLabel = (k, v) => k === 'budget' ? budText(v) : FIT.find(f => f[0] === k)[2].find(x => x[0] === v)?.[1] || '';
// 문자 앱이 내용을 못 채우는 곳(카카오톡 등 앱 안 브라우저, PC)에서만 '내용 복사'를 작게 둔다
// 문자 내용 자동 입력이 잘 안 되는 앱 안 브라우저(카카오톡 등)에서는 복사 버튼을 앞에 둔다
const inApp = /KAKAOTALK|Instagram|FBAN|FBAV|NAVER\(inapp|Line\//i.test(navigator.userAgent);
const needCopy = inApp || matchMedia('(hover:hover) and (pointer:fine)').matches;
const MASCOT = 'assets/brand/partners-mascot.webp';

export default async function (root, ctx) {
  const { home, dealer: d } = ctx, c = contactLinks(d, home), q = new URLSearchParams(location.search);
  // 다른 화면(차량 상세 등)에서 상담 종류를 담아 들어왔으면 헤더에 뒤로 화살표를 둔다
  if (['type', 'v', 'model', 'car'].some(k => q.has(k))) setNavBack(navLeave);
  const digits = String(d?.phone || '').replace(/\D/g, '');
  const form = home.formsOpen === true, legacy = form && !!(T[q.get('type')] || q.get('model'));
  const wishIds = wish.list().slice(0, 30);
  // 대표 이름·직함·캐릭터: 운영관리 › 대표 프로필(공개 항목) 우선, 없으면 기존 판매자 정보
  const prof = configured ? await api.getRepresentativeProfile().catch(() => null) : null;
  const pick = k => String(prof?.[k] || d?.[k] || '').trim();
  const name = pick('name'), role = pick('title') || '대표', mascot = prof?.mascotUrl || to(MASCOT);
  const addr = String(d?.address || '').trim(), mapHref = addr ? `https://map.naver.com/p/search/${encodeURIComponent(addr)}` : '';
  // 판매 중 차량(맞춤 차량·관심차량·ASK가 함께 쓴다). 한 번만 읽는다
  let listedP = null; const listed = () => listedP ??= (configured ? api.getListed().catch(() => []) : Promise.resolve([]));
  // 차량 상세의 '상담하기'로 들어오면 그 차량을 골라 둔 채 선택창을 연다
  const carQ = /^[a-z0-9]{6,40}$/i.test(q.get('car') || '') ? q.get('car') : '';
  // 차량 상세 '할부 예상'에서 고른 조건(선수금%-개월)
  const lq = (q.get('loan') || '').match(/^(\d{1,3})-(\d{2})$/), loanQ = carQ && lq && +lq[1] <= 100 && LOAN_MONTHS.includes(+lq[2]) ? { down: +lq[1], months: +lq[2] } : null;
  const LT = loanQ ? loanTerms(configured ? await api.getCost().catch(() => null) : null) : null;
  let type = T[q.get('type')] ? q.get('type') : q.get('model') ? 'want' : 'buy', draw = () => {};
  // 방문예약은 차량 상세와 같은 창으로 연다(?v=차량이 있으면 그 차량으로)
  const visitWays = html`<div class="ways">${c.tel ? html`<a href="${c.tel}">전화 상담</a>` : ''}${c.kakao ? html`<a href="${c.kakao}" target="_blank" rel="noopener">카카오톡 상담</a>` : ''}</div>`;
  let visitCar;
  const openV = async () => {
    const vid = q.get('v') || '';
    if (visitCar === undefined) {
      visitCar = null;
      if (configured && /^[a-z0-9]{6,40}$/i.test(vid)) try { const x = await api.getCarInfo(vid); if (x && x.status !== 'sold') visitCar = { ...x, id: vid }; } catch (e) { console.error(e); }
    }
    openVisit({ v: visitCar, media: visitCar?.cover?.mid ? [{ ...api.urls(visitCar.id, visitCar.cover.mid), actual: true }] : [], contact: visitWays, consult: menuOn(home, 'chat') ? () => { location.href = to(`chat/?topic=visit${visitCar ? `&v=${visitCar.id}` : ''}`); } : null });
  };
  const goalBtn = k => html`<button type="button" class="cx__goal" data-goal="${k}">${GOALS[k][0]}<b>${GOALS[k][1]}</b>${I.up}</button>`;
  const live = home.askLive === true;
  // 채팅 상담(v4.46): 상담문의의 첫 버튼. 문자는 채팅 화면 안 작은 링크로 남긴다. 채팅 메뉴가 꺼져 있으면 기존 문자 상담
  const chatOn = configured && form && menuOn(home, 'chat');

  set(root, html`<section class="pg pg--cx">
    <div class="cx__s1">
    <div class="cx__me" id="cxme">
      <div class="cx__id">
        <p class="cx__en">TESLA ONLY</p>
        <h1>테슬라에 관한<br>모든 이야기.</h1>
        <p class="cx__who"><small>${home.brandName || 'PARTNERS'} ${role}</small>${name ? html`<b>${name}</b>` : ''}</p>
        <p class="cx__on" hidden>지금 상담 가능</p>
      </div>
      <img class="cx__mascot" src="${mascot}" alt="${name ? `${name} ${role} 캐릭터` : `${role} 캐릭터`}" width="300" height="375" decoding="async" fetchpriority="high">
    </div>
    <div class="cx__direct">
      ${chatOn ? html`<a class="cx__btn cx__btn--sms cx__btn--chat" id="cxchat" href="${to('chat/')}" data-ev="cta" data-v="chat">${I.sms}<b>채팅 상담</b></a>`
        : digits ? html`<a class="cx__btn cx__btn--sms" href="${C.smsHref(digits)}" data-ev="cta" data-v="sms">${I.sms}<b>문자 상담</b></a>` : ''}${digits ? html`<a class="cx__btn cx__btn--tel" href="${c.tel}" data-ev="tel">${I.tel}<b>전화 상담</b></a>`
        : c.kakao ? html`<a class="cx__btn cx__btn--tel" href="${c.kakao}" target="_blank" rel="noopener" data-ev="kakao"><b>카카오톡 상담</b></a>` : ''}
    </div>
    <div class="cx__goals" role="group" aria-label="목적별 상담">${goalBtn('pick')}${goalBtn('visit')}
      <button type="button" class="cx__goal cx__goal--wide" data-goal="wish">${I.heart}<b>관심차량 상담</b><span class="cx__n" aria-label="관심차량 ${wishIds.length}대">${wishIds.length}</span>${I.up}</button>
    </div>
    </div>
    <div class="cx__s2">
    <button type="button" class="cx__ask" data-askopen aria-label="ASK PARTNERS 질문하기">
      <span class="cx__askh">${I.spark}ASK PARTNERS${live ? html`<i>AI</i>` : ''}</span>
      <b>무엇이든 물어보세요.</b><small>테슬라 구매부터 차량 관리까지</small>
      <span class="cx__askin"><span>궁금한 내용을 입력하세요</span>${I.arrow}</span>
    </button>
    ${legacy ? html`<div class="cx__form"><div class="chips chips--type" role="group" aria-label="상담 종류">${Object.entries(T).map(([k, l]) => html`<button type="button" data-t="${k}">${l}</button>`)}${menuOn(home, 'sell') ? html`<a href="${to('sell/')}">내 차 판매</a>` : ''}</div></div>` : ''}
    <div id="lf"></div>
    <div class="cx__foot">
      ${addr ? html`<a class="cx__map" href="${mapHref}" target="_blank" rel="noopener" data-ev="cta" data-v="map">${I.pin}<span><b>오시는 길</b><small>${addr}</small></span>${I.next}</a>` : ''}
      <button type="button" class="infolink" data-info>사업자 정보</button>
    </div>
    </div>
  </section>
  <div class="cx__sheet" id="cxs" hidden><div class="cx__dim" data-close></div><div class="cx__panel" role="dialog" aria-modal="true" aria-labelledby="cxst"><span class="cx__grip" aria-hidden="true"></span><div id="cxsb"></div></div></div>`);

  /* ---------- 한 화면(모바일) ----------
     대표 소개·직접 상담·목적별 상담·ASK PARTNERS·오시는 길·사업자 정보를 하단 탭(가운데 솟은 버튼 포함) 위 한 화면에 모두 둔다.
     높이가 낮은 기기는 CSS가 간격·캐릭터·버튼 높이를 줄여 맞춘다. 상담 신청서를 화면에 바로 펼치는 경우만 아래로 이어진다 */
  const s1 = $('.cx__s1', root), s2 = $('.cx__s2', root), moving = [$('.cx__ask', root), $('.cx__foot', root)];
  const fixedForm = legacy || (form && !(c.tel || c.kakao));
  // 실제 높이를 재서 맞춘다: 캐릭터를 먼저 줄이고(150→88px), 하단 메뉴 위로 20px 여백을 남긴다, 그래도 넘치면 단계별로 촘촘하게(c1 ASK 두 줄 카드 → c2 목적별 상담 한 줄형 → c3 더 촘촘)
  const LV = ['is-c1', 'is-c2', 'is-c3'], over = () => { const r = s1.getBoundingClientRect(), last = s1.lastElementChild?.getBoundingClientRect(); return last ? Math.ceil(last.bottom + 20 - (r.bottom - parseFloat(getComputedStyle(s1).paddingBottom))) : 0; };
  const place = () => {
    if (fixedForm || !s1.isConnected) return;
    const one = matchMedia('(max-width:980px)').matches;
    if (one) s1.append(...moving); else s2.prepend(...moving);
    s1.classList.remove('is-one', ...LV); s1.style.removeProperty('--cx-m'); s1.style.removeProperty('row-gap'); s1.style.removeProperty('padding-top');
    s2.hidden = !s2.querySelector('.cx__ask,.cx__foot,.cx__form') && !$('#lf', root)?.childElementCount;
    if (!one) return;
    s1.classList.add('is-one');
    for (let i = 0; ; i++) {
      const o = over(); if (o <= 0) break;
      const m = $('.cx__mascot', s1), mh = m?.offsetHeight || 0;
      if (mh > 88) { s1.style.setProperty('--cx-m', `${Math.max(88, mh - o)}px`); if (over() <= 0) break; }
      if (i >= LV.length) break;
      s1.classList.add(LV[i]); s1.style.removeProperty('--cx-m');
    }
    // 남는 높이는 아래에 몰지 않고 항목 사이 간격으로 고르게 나눈다(줄 간격만, 최대 32px). 아래에는 20px만 남긴다
    const n = [...s1.children].filter(e => e.offsetParent).length - 1;
    // v4.48: 남는 높이는 먼저 캐릭터를 키우고(최대 210px, 위쪽으로 자람), 다음 머리글 아래 여백(최대 +12px), 나머지는 줄 간격(최대 32px)
    let spare = -over();
    const m = $('.cx__mascot', s1), mh = m?.offsetHeight || 0;
    if (spare > 0 && m && mh < 210) { s1.style.setProperty('--cx-m', `${Math.min(210, mh + Math.floor(spare * 0.6))}px`); spare = -over(); }
    if (spare > 0) { const top = Math.min(12, Math.floor(spare / 3)), pt = parseFloat(getComputedStyle(s1).paddingTop) || 0; s1.style.paddingTop = `${pt + top}px`;
      if (n > 0) { const g = parseFloat(getComputedStyle(s1).rowGap) || 0; s1.style.rowGap = `${Math.min(32, g + Math.floor((spare - top) / n))}px`; } }
  };
  place(); document.fonts?.ready.then(place);
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(place, 120); });

  /* ---------- 선택창 ---------- */
  // 선택창은 body로 옮겨 하단 메뉴보다 위에 뜨게 한다(본문은 쌓임 맥락이 따로 있다)
  const sheet = $('#cxs', root), body = $('#cxsb', root); document.body.append(sheet);
  let cars = null, pickId = '', goal = '', askQ = '', stock = null;
  const fit = { etc: '' };
  const fitCars = () => stock ? findFit({ ...fit, purpose: fit.purpose === 'etc' ? '' : fit.purpose, budget: fit.budget ? +fit.budget : 0, model: fit.model || 'any' }, stock).slice(0, 3).map(r => r.v) : [];
  const msgFor = () => {
    if (goal === 'ask') return askQ ? `안녕하세요. ASK PARTNERS에서 남긴 질문입니다.\n${askQ}` : GOALS.ask[2];
    if (goal === 'pick') {
      const cond = FIT.map(([k, l]) => fit[k] ? `${l}: ${k === 'purpose' && fit[k] === 'etc' ? (fit.etc.trim() || '기타') : fitLabel(k, fit[k])}` : '').filter(Boolean).join(' · ');
      const list = cond ? fitCars().map(v => `- ${fullName(v)} · ${man(v.price)}`) : [];
      return [GOALS.pick[2], cond, ...(list.length ? ['함께 보고 싶은 차량', ...list] : [])].filter(Boolean).join('\n');
    }
    if (goal !== 'wish') return GOALS[goal][2];
    const v = cars?.find(x => x.id === pickId);
    const loan = loanQ && v?.id === carQ && v.price ? `\n할부 희망: ${guessNote(LT, loanQ)} 시 월 약 ${monthlyGuess(v.price, LT, loanQ).toLocaleString()}만원(예상)` : '';
    const hi = loan ? '안녕하세요. 이 차량 할부 상담을 받고 싶습니다.' : '안녕하세요. 관심 차량 상담을 받고 싶습니다.';
    return v ? `${hi}\n${fullName(v)} · ${man(v.price)}${loan}\n${new URL(to(`car/?id=${v.id}`), location.href).href}` : hi;
  };
  // 작은 사진이 아직 없는 차량은 중간 크기 사진으로 바꿔 보여 준다
const thumb = v => v.img ? html`<img src="${v.img}" alt="" width="64" height="44" loading="lazy" data-m="${v.imgM || ''}" onerror="this.onerror=null;if(this.dataset.m)this.src=this.dataset.m">` : html`<i></i>`;
  const drawSheet = () => {
    const [ic, label] = goal === 'wish' ? loanQ ? [I.wallet, '할부 상담'] : [I.heart, carQ ? '이 차량 상담' : '관심 차량 상담'] : GOALS[goal];
    const live = cars?.filter(v => v.status !== 'sold') || [], sold = cars?.filter(v => v.status === 'sold') || [];
    const v = goal === 'wish' ? pickId : goal, noCar = goal === 'wish' && cars && !live.length;
    const fr = goal === 'pick' ? fitCars() : [], anyFit = FIT.some(([k]) => fit[k] && fit[k] !== 'etc');
    const bi = fit.budget ? budAt(fit.budget) : BUD.last, bp = bi / BUD.last * 100;
    set(body, html`<h2 id="cxst" class="cx__st">${ic}${label}<button type="button" class="cx__x" data-close aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></h2>
      ${goal === 'pick' ? html`${FIT.map(([k, l, opts]) => k === 'budget'
          ? html`<div class="cx__fit cx__fit--rng"><p>${l}</p><label class="cx__rng"><output id="cxbo">${budText(fit.budget)}</output><input type="range" min="0" max="${BUD.last}" step="1" value="${bi}" data-budget style="--p:${bp}%" aria-label="예산(만원 이하)" aria-valuetext="${budText(fit.budget)}"></label></div>`
          : html`<div class="cx__fit" role="group" aria-label="${l}"><p>${l}</p><div style="--n:${opts.length}">${opts.map(([val, t]) => html`<button type="button" data-fit="${k}" data-val="${val}" aria-pressed="${fit[k] === val}">${t}</button>`)}</div></div>`)}
        ${fit.purpose === 'etc' ? html`<input class="cx__etc" id="cxetc" type="text" data-etc maxlength="40" enterkeyhint="done" autocomplete="off" placeholder="예: 캠핑, 장거리 출장" aria-label="기타 용도" value="${fit.etc}">` : ''}
        <p class="cx__fitn" aria-live="polite">${!stock ? html`<span class="ld ld--in" role="status" aria-label="불러오는 중"><i></i></span>` : !anyFit ? `지금 판매 중인 차량 ${stock.length}대` : fr.length ? `조건에 맞는 판매 차량 ${fr.length}대` : '조건에 맞는 판매 차량이 없어요. 대표가 찾아 드려요.'}</p>
        ${fr.length && anyFit ? html`<ul class="cx__cars cx__cars--fit">${fr.map(x => html`<li><a href="${to(`car/?id=${x.id}`)}">${thumb({ img: x.cover?.mid && api.urls(x.id, x.cover.mid).s, imgM: x.cover?.mid && api.urls(x.id, x.cover.mid).m })}<span><b>${fullName(x)}</b><small>${[x.year && `${x.year}년식`, x.km != null && `${num(x.km)}km`, man(x.price)].filter(Boolean).join(' · ')}</small></span></a></li>`)}</ul>` : ''}` : ''}
      ${goal === 'ask' && askQ ? html`<p class="cx__q">${askQ}</p><p class="cx__qn">대표가 직접 확인하고 답해 드려요.</p>` : ''}
      ${goal === 'wish' ? (cars ? html`<ul class="cx__cars" role="radiogroup" aria-label="문의할 차량">${live.map(x => html`<li><button type="button" role="radio" data-car="${x.id}" aria-checked="${x.id === pickId}">${thumb(x)}<span><b>${fullName(x)}</b><small>${man(x.price)}</small></span></button></li>`)}${sold.map(x => html`<li><span class="cx__sold">${thumb(x)}<span><b>${fullName(x)}</b><small>판매 완료</small></span></span></li>`)}</ul>` : loading(2)) : ''}
      ${noCar ? '' : digits ? html`<div class="cx__acts">
        <a class="cx__btn cx__btn--sms" href="${C.smsHref(digits, msgFor())}" data-ev="cta" data-v="${v}">${I.sms}<b>문자로 문의하기</b></a>
        <a class="cx__btn cx__btn--tel" href="${c.tel}" data-ev="tel" data-v="${v}">${I.tel}<b>전화로 문의하기</b></a></div>
        ${needCopy ? html`<button type="button" class="cx__copy" data-copy>${I.copy}<span>문자에 내용이 안 채워지면 복사</span></button>` : ''}`
        : c.kakao ? html`<div class="cx__acts"><a class="cx__btn cx__btn--tel" href="${c.kakao}" target="_blank" rel="noopener" data-ev="kakao"><b>카카오톡으로 문의하기</b></a></div>` : ''}`);
  };
  const open = async g => {
    goal = g; drawSheet();
    if (g === 'pick' && !stock) listed().then(l => { stock = l.filter(v => v.status === 'available' && v.price > 0); if (goal === 'pick') drawSheet(); }); sheet.hidden = false; requestAnimationFrame(() => sheet.classList.add('is-open'));
    document.documentElement.style.overflow = 'hidden'; rel ??= onBack(() => { rel = null; close(); });
    if (g === 'wish' && !cars) {
      const list = await Promise.all((carQ ? [carQ, ...wishIds.filter(x => x !== carQ)] : wishIds).map(id => configured ? api.getCarInfo(id).catch(() => null) : null));
      cars = list.filter(Boolean).map(x => ({ ...x, img: x.status === 'sold' ? '' : api.coverOf(x), imgM: x.status !== 'sold' && x.cover?.mid ? api.urls(x.id, x.cover.mid).m : '' }));
      pickId = cars.find(x => x.status !== 'sold')?.id || '';
      if (goal === 'wish') drawSheet();
    }
  };
  let rel = null; // 휴대폰 뒤로 버튼으로 시트만 닫는다
  const close = () => { rel?.(); rel = null; const p = $('.cx__panel', sheet); p.style.bottom = p.style.maxHeight = ''; sheet.classList.remove('is-open'); document.documentElement.style.overflow = ''; setTimeout(() => { sheet.hidden = true; }, 200); };
  const onClick = async e => {
    const g = e.target.closest('[data-goal]');
    // 온라인 접수가 켜져 있으면 내 차 판매는 전용 화면(차량·사진·연락처)으로 보낸다
    if (g?.dataset.goal === 'visit' && form && configured) return openV();
    // 관심차량: 관심차량 화면과 같은 일괄 상담 창(여러 대 골라 한 번에). 저장한 차량이 없으면 매물조회로
    if (g?.dataset.goal === 'wish') return wishConsult();
    if (g) { if (g.dataset.goal === 'ask') askQ = ''; return open(g.dataset.goal); }
    if (e.target.closest('[data-askopen]')) return ask();
    const f = e.target.closest('[data-fit]'); if (f) { const k = f.dataset.fit; fit[k] = fit[k] === f.dataset.val ? '' : f.dataset.val; drawSheet(); if (k === 'purpose' && fit[k] === 'etc') { const t = $('#cxetc', body); t.focus({ preventScroll: true }); } return; }
    if (e.target.closest('[data-close]')) return close();
    const car = e.target.closest('[data-car]'); if (car) { pickId = car.dataset.car; return drawSheet(); }
    const cp = e.target.closest('[data-copy]');
    if (cp) { try { await navigator.clipboard.writeText(msgFor()); $('span', cp).textContent = '복사했습니다'; } catch { $('span', cp).textContent = '복사하지 못했습니다'; } return; }
    if (e.target.closest('[data-visit-open]')) return openV();
    const t = e.target.closest('[data-t]'); if (t) { type = t.dataset.t; draw(); }
  };
  root.addEventListener('click', onClick); sheet.addEventListener('click', onClick);
  // 예산 슬라이드바·기타 용도: 끄는 동안·입력하는 동안 다시 그리지 않고 글자·문자 내용만 바꾼다. 손을 떼면 맞는 차량을 다시 찾는다
  const smsSync = () => { const a = $('.cx__btn--sms', body); if (a) a.href = C.smsHref(digits, msgFor()); };
  sheet.addEventListener('input', e => {
    const r = e.target.closest('[data-budget]');
    if (r) { fit.budget = +r.value >= BUD.last ? '' : String(BUD.vals[+r.value]); r.style.setProperty('--p', `${r.value / BUD.last * 100}%`); r.setAttribute('aria-valuetext', budText(fit.budget)); $('#cxbo', body).textContent = budText(fit.budget); return smsSync(); }
    if (e.target.matches('[data-etc]')) { fit.etc = e.target.value.slice(0, 40); smsSync(); }
  });
  sheet.addEventListener('change', e => { if (e.target.closest('[data-budget]')) drawSheet(); });
  sheet.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-etc]')) e.target.blur(); });
  // 키보드가 올라오면 선택창을 키보드 위로 올리고 높이를 줄인다(문의 버튼은 창 아래에 붙어 있다)
  const vv = window.visualViewport, kb = () => { if (sheet.hidden || !vv) return; const p = $('.cx__panel', sheet), off = Math.max(0, innerHeight - vv.height - vv.offsetTop); p.style.bottom = off ? `${off}px` : ''; p.style.maxHeight = off ? `${vv.height - 8}px` : ''; };
  vv?.addEventListener('resize', kb); vv?.addEventListener('scroll', kb);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) close(); });
  // 손잡이를 아래로 끌어 닫기
  let y0 = null;
  sheet.addEventListener('touchstart', e => { if (e.target.closest('.cx__grip, .cx__st')) y0 = e.touches[0].clientY; }, { passive: true });
  sheet.addEventListener('touchend', e => { if (y0 != null && e.changedTouches[0].clientY - y0 > 60) close(); y0 = null; });
  if (carQ) open('wish');
  const wishConsult = async () => {
    if (!wishIds.length) { toast('매물조회에서 마음에 드는 차량의 하트를 눌러 주세요'); return setTimeout(() => location.assign(to('cars/')), 900); }
    const l = await listed(), mine = wishIds.map(id => l.find(v => v.id === id)).filter(v => v?.cover?.mid);
    if (mine.length) return wishAsk(mine, { dealer: d, home }, 'contact');
    open('wish'); // 목록을 못 읽었으면 기존 한 대씩 고르는 창
  };
  // ASK PARTNERS 일반 상담: 차량 상세 ASK와 같은 창·답 형식. 대표 연결은 이 화면의 문자·전화 창으로
  const ask = () => { track('ask', { page: 'ask:contact' }); openAsk({ home, live, listed, faq: () => configured ? api.getContents('faq', 20) : Promise.resolve([]), consult: x => { askQ = x || ''; setTimeout(() => open('ask'), 220); }, fit: () => setTimeout(() => open('pick'), 220), visit: () => setTimeout(() => (form && configured ? openV() : open('visit')), 220) }); };

  /* ---------- 진행 중인 채팅, 대표 상담 가능 표시 ---------- */
  let stop = null;
  if (chatOn) {
    if (form) C.watchLive(x => { const on = C.liveOn(x); $('#cxme', root)?.classList.toggle('is-live', on); const b = $('.cx__on', root); if (b && b.hidden === on) { b.hidden = !on; place(); } }).then(s => { stop = s; }).catch(() => {});
    C.peek().then(async me => {
      const m = me && await C.myConsult(me); if (!m || m.status === 'closed') return;
      // 진행 중인 채팅은 줄을 늘리지 않고 채팅 버튼 이름으로 알린다
      const b = $('#cxchat', root); if (!b) return; b.classList.toggle('is-new', !!m.custNew);
      set(b, html`${I.sms}<b>${m.custNew ? '대표 답장 도착' : '채팅 이어가기'}</b>`);
    }).catch(() => {});
  }
  addEventListener('pagehide', () => stop?.(), { once: true });

  /* ---------- 기존 신청 양식: 다른 화면에서 상담 종류를 담아 들어왔거나 연락처가 하나도 없을 때 ---------- */
  if (!(legacy || (form && !(c.tel || c.kakao)))) return;
  let vehicle = null; const vid = q.get('v') || '';
  if (configured && /^[a-z0-9]{6,40}$/.test(vid)) try { const x = await api.getCarInfo(vid); if (x && x.status !== 'sold') vehicle = { id: vid, name: `${fullName(x)} (${x.stockNo})` }; } catch (e) { console.error(e); }
  const booking = await S.getBooking().catch(() => null);
  const prefill = { model: q.get('model') || '', trim: q.get('trim') || '', purpose: (q.get('purpose') || '').slice(0, 60), budget: (q.get('budget') || '').slice(0, 6) };
  draw = () => { $$('[data-t]', root).forEach(b => b.setAttribute('aria-pressed', b.dataset.t === type)); if (type === 'visit') { set($('#lf'), html`<button type="button" class="btn btn--red" data-visit-open>방문 날짜·시간 고르기</button>`); return openV(); } leadForm($('#lf'), type, { ...ctx, booking, prefill, topic: q.get('topic'), vehicle: type === 'want' ? null : vehicle }); };
  draw();
  if (legacy) $('.cx__form', root)?.scrollIntoView({ block: 'start' });
}
