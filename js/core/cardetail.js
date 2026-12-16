// 고객용 차량 상세(모바일 우선): 한 화면 = 한 주제. 위아래로 넘기면 다음 주제로 바뀐다.
// 상단 헤더와 하단 구매 버튼(상담하기·방문예약·바로구매)은 항상 고정. 넘치는 내용은 아래 창(시트)에서 본다.
import { html, raw, set, $, $$, num, km, safeUrl, dateText, toast, toMs } from './util.js';
import { HISTORY, HW, AP, YN, LIEN, SALETYPE, fullName, photoGroup, photoGroups, priceDrop, confirmedOptions, trustItems } from './model.js';
import { EXT_COLORS, INT_COLORS } from './colors.js';
import { ytId, getExtSvc } from './public-api.js';
import { KINDS, NOTICE, liveSvcs, previewSvcs, okUrl, okLogo, inKakao, kakaoOut, savePlan, readPlan, donePlan } from './extsvc.js';
import { openViewer } from './viewer.js';
import { photoLabel } from './shots.js';
import { loanPlan, loanTerms, LOAN_MONTHS } from './calc.js';
import { rankOptions, genOf, optArt, splitHighlights } from './options.js';
import { configured, fileUrl } from './firebase.js';
import { sheet, ways as waysRow } from './asksheet.js';
import { askBtn } from './askbtn.js';
import { inspectMap } from './inspect-map.js';
import { VIEWS, MARKS } from './report-view.js';
import { demo } from './demo-flag.js';
import { contactLinks, sellerRows } from './detail.js';
import { track, trackOnce, dwellStart, dwellMove, DW_KEYS } from './track.js';
import { valueBox } from './buyflow.js';
import { evaluate, gauge, diffText, tierOf, TIERS } from './pricecomp.js';
import { questions, answer, similar, normQ, peek } from './askp.js';
import { payInfo, mountWidget, takeReturn, payCall, errMsg } from './pay.js';

const svg = p => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`);
// AI 표시(ASK PARTNERS): 곡선 네 꼭지 별 + 작은 별, 샴페인 골드 그라디언트(정의는 문서에 한 번)
const AI_SVG = raw(`<svg class="aiic" viewBox="0 0 24 24" aria-hidden="true"><path fill="url(#cd-ai-g)" d="M10 4.5c.9 5 2.6 6.9 8 8.5-5.4 1.6-7.1 3.5-8 8.5-.9-5-2.6-6.9-8-8.5 5.4-1.6 7.1-3.5 8-8.5z"/><path fill="url(#cd-ai-g)" opacity=".85" d="M18.6 2c.35 2 .95 2.7 3.4 3.4-2.45.7-3.05 1.4-3.4 3.4-.35-2-.95-2.7-3.4-3.4 2.45-.7 3.05-1.4 3.4-3.4z"/></svg>`);
const I = {
  ai: AI_SVG,
  won: svg('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 18h.01M12 18h3.5"/>'), cal: svg('<rect x="3.500" y="5" width="17" height="15" rx="2"/><path d="M3.500 10h17M8 3v4M16 3v4M8 14h2M14 14h2"/>'), zoom: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'), card: svg('<path d="M19 7V5.500A1.500 1.500 0 0 0 17.500 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1H5"/><path d="M16 13.500h.01"/>'), shield: svg('<path d="M12 3l7 3v5c0 4.500-3 8-7 10-4-2-7-5.500-7-10V6z"/><path d="M9 12l2 2 4-4"/>'),
  down: svg('<path d="M7 10l5 5 5-5"/>'), upc: svg('<path d="M7 14l5-5 5 5"/>'), next: svg('<path d="M9 6l6 6-6 6"/>'),
  ok: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), warn: svg('<path d="M12 7v6M12 17h.01"/>'), dash: svg('<path d="M8 12h8"/>'), dot: svg('<circle cx="12" cy="12" r="3.5"/>'),
  play: svg('<path d="M8 5l11 7-11 7z"/>'), up: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'), doc: svg('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>'), tel: svg('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'),
  chat: svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.7A8 8 0 1 1 21 12z"/>'),
  copy: svg('<rect width="12" height="12" x="9" y="9" rx="2"/><path d="M5 15c-1.1 0-2-.9-2-2V5c0-1.1.9-2 2-2h8c1.1 0 2 .9 2 2"/>'),
  ext: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  // 가격 이상의 구매 가치 아이콘(Gauge·Calendar·BatteryCharging·Sparkles·Shield·Chip) + 비교(저울)
  vkm: svg('<path d="M4.5 17a8.5 8.5 0 1 1 15 0"/><path d="M12 13.5l3.5-4"/><circle cx="12" cy="14" r="1.2"/>'),
  vyear: svg('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>'),
  vok: svg('<path d="M12 3.5l7 2.8v5.2c0 4.3-3 7.6-7 9-4-1.4-7-4.7-7-9V6.3z"/><path d="M8.8 12l2.2 2.2 4.2-4.4"/>'),
  vperf: svg('<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>'), vsw: svg('<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9.5 9.5h5v5h-5zM9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>'),
  vbat: svg('<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 10.5v3M11.5 9l-2 3h3l-2 3"/>'), vwon: svg('<circle cx="12" cy="12" r="8.5"/><path d="M7.5 9l2 6 2.5-5 2.5 5 2-6M7 12h10"/>'), vown: svg('<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>'),
  scale: svg('<path d="M12 4v16M7 20h10M5 7h14M5 7l-2.5 6a2.5 2.5 0 0 0 5 0zM19 7l-2.5 6a2.5 2.5 0 0 0 5 0z"/>'), form: svg('<path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h3"/>'),
};
const para = t => String(t || '').split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => html`<p>${s}</p>`);
const row = (k, v) => v === '' || v == null || v === false ? '' : html`<div><dt>${k}</dt><dd>${v}</dd></div>`;
const unk = x => x === 'unknown';
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
// 바로구매: 손잡이를 끝까지 밀면 열린다(실수로 눌리지 않게). 키보드는 Enter/Space로 바로 열림(e.detail 0)
// 미는 동안 지나간 자리에 PARTNERS 레터링이 드러나고, 끝까지 가면 체크·빛 효과 뒤 바로구매 창이 열린다
function slideBuy(b, complete) {
  const k = b.querySelector('.cta__knob'); let x0 = null, max = 0, dx = 0, busy = false;
  const to = (v, anim) => { k.style.transition = anim ? 'transform .3s cubic-bezier(.2,.8,.2,1)' : 'none'; k.style.transform = `translateX(${v}px)`; b.classList.toggle('is-anim', !!anim); b.style.setProperty('--x', `${v}px`); b.style.setProperty('--p', max ? (v / max).toFixed(3) : 0); };
  b.addEventListener('pointerdown', e => { if (e.button || busy) return; e.stopPropagation(); max = b.clientWidth - k.offsetWidth - 8; x0 = e.clientX; dx = 0; b.setPointerCapture?.(e.pointerId); });
  b.addEventListener('pointermove', e => { if (x0 == null) return; dx = Math.max(0, Math.min(max, e.clientX - x0)); to(dx); });
  const end = e => {
    if (x0 == null) return; x0 = null;
    if (e.type === 'pointercancel' || !(max && dx >= max * .82)) return to(0, true);
    complete();
    busy = true; b._t = performance.now(); to(max, true); b.classList.add('is-done'); navigator.vibrate?.([10, 40, 16]);
    setTimeout(() => { b._t = performance.now(); b.click(); }, calm() ? 0 : 300);
    setTimeout(() => { b.classList.remove('is-done'); to(0, true); busy = false; }, 900);
  };
  addEventListener('pageshow', () => { b.classList.remove('is-done'); busy = false; to(0); });
  b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
}
// 그냥 누르면 밀어 보라는 뜻으로 손잡이가 살짝 움직인다
function nudge(b) { const k = b.querySelector('.cta__knob'); if (!k || calm()) return; k.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(22px)' }, { transform: 'translateX(0)' }], { duration: 520, easing: 'cubic-bezier(.3,.7,.3,1)' }); }
const driveShort = d => (String(d).match(/\(([A-Z]+)\)/) || [])[1] || d;
const ok = x => x !== '' && x != null && Number.isFinite(+x);
function since(d) {
  const m = /^(\d{4})-(\d{2})/.exec(d || ''); if (!m) return '';
  const now = new Date(), n = (now.getFullYear() - m[1]) * 12 + now.getMonth() + 1 - m[2]; if (n < 1) return '';
  return [n >= 12 && `${Math.floor(n / 12)}년`, n % 12 && `${n % 12}개월`].filter(Boolean).join(' ');
}

/* ---------- 구매 비용 계산(구매 비용 계산 화면과 같은 기준) ---------- */
export function costItems(v, D) {
  const own = (v.fees || []).map(f => [f.name, +f.amount || 0]), taxOk = D && ok(D.taxRate) && ok(D.reg);
  const items = [...own, ...(taxOk ? [['취득세(예상)', Math.round(v.price * D.taxRate / 100)], ...(own.length ? [] : [['이전 등록 비용', +D.reg], ok(D.fee) && ['수수료', +D.fee]])] : [])].filter(x => x && x[1] > 0);
  return { items, total: v.price + items.reduce((a, x) => a + x[1], 0), full: taxOk };
}
const PAY = { cash: '현금', loan: '할부', mix: '혼합' };
const DOWNS = [0, 10, 20, 30, 50];
// 할부 체감: 하루 금액(100원 단위)과 '일시불 → 지금 낼 돈 + 월 납입' 비교. 금리는 예시 금리(확정 아님)
const perDay = pay => Math.round(pay * 1e4 / 30 / 100) * 100;
const won = m => m ? `${num(m)}만원` : '0원';
function loanHero(v, x, S) {
  const dn = Math.round(v.price * S.down / 100);
  return html`<section class="lh" aria-live="polite"><p class="lh__k">할부로 사면</p>
    <p class="lh__m"><span>월</span><b>${num(x.pay)}</b><small>만원</small></p>
    <p class="lh__d">하루 약 <b>${num(perDay(x.pay))}원</b> · ${S.months}개월 · 연 ${x.rate}% 예시 금리</p>
    <div class="lh__bar" role="img" aria-label="차량가 ${num(v.price)}만원 중 지금 ${won(dn)}, 나머지 ${num(x.principal)}만원은 ${S.months}개월로 나눠 내요" data-w="${S.down}" data-n="${S.months}"><i></i><s></s></div>
    <dl class="lh__vs"><div><dt>일시불이면</dt><dd>${num(v.price)}만원</dd></div><div class="is-now"><dt>지금 낼 돈</dt><dd>${won(dn)}</dd></div><div><dt>나눠 낼 돈</dt><dd>${num(x.principal)}만원</dd></div></dl></section>`;
}
const loanChips = S => html`<div class="lc"><p class="cs__k">선수금</p><div class="cs__chips" role="radiogroup" aria-label="선수금">${DOWNS.map(d => html`<button type="button" role="radio" data-dn="${d}" aria-checked="${S.down === d}">${d}%</button>`)}</div>
  <p class="cs__k">기간</p><div class="cs__chips" role="radiogroup" aria-label="할부 기간">${LOAN_MONTHS.map(m => html`<button type="button" role="radio" data-mo="${m}" aria-checked="${S.months === m}">${m}개월</button>`)}</div></div>`;
// 막대: 선수금 칸 너비와 나머지를 개월 수만큼 나눈 칸(인라인 style 대신 CSS 변수)
const paintBar = b => $$('.lh__bar', b).forEach(e => { e.style.setProperty('--w', `${e.dataset.w}%`); e.style.setProperty('--n', e.dataset.n); });

/* ---------- 섹션 정의 ---------- */
// 차량 상세 섹션 순서(사용자 결정 2026-12-15): 매력·전문성 → 가격 합리성 → 불안 해소 → 상세정보. 데이터 없는 섹션은 건너뛴다
// 공식 증빙자료는 v3.55부터 과거이력 화면 아래에 함께 보여 준다(독립 섹션 없음)
export const SECTION_ORDER = ['first', 'why', 'opts', 'price', 'video', 'check', 'hist', 'spec'];
const TOC = { first: '차량 첫인상', price: '한눈에 보는 시세', ask: 'ASK PARTNERS', why: '대표가 고른 이유', opts: '주요 옵션', video: '실제 차량 영상', check: '대표 직접 점검', hist: '차량 과거이력', spec: '차량 상세정보' };
const EN = { price: 'MARKET VALUE', ask: 'ASK PARTNERS', why: 'WHY THIS CAR', opts: 'OPTIONS', video: 'VIDEO', check: 'DIRECT INSPECTION', hist: 'HISTORY', spec: 'SPECIFICATIONS' };
const TITLE = { price: TOC.price, ask: '이 차량이 궁금하신가요?', why: '대표가 고른 이유', opts: '주요 옵션', video: '영상으로 보는 이 차량', check: '대표 직접 점검', hist: '차량 과거이력', spec: '차량 상세정보' };
const askButton = (first = false) => html`<span class="sx__r">${askBtn({ small: first })}</span>`;
const head = (k, n, total, title = TITLE[k]) => html`<header class="sx__h"><p class="sx__l"><span>${k === 'ask' ? I.ai : ''}${EN[k]}</span>${askButton()}</p><h2>${title}</h2></header>`;

/* 01 차량 첫인상 */
function sFirst(c) {
  const { v, media, n, total } = c, was = priceDrop(v), col = EXT_COLORS.find(x => x.code === v.extColorCode), cond = v.condition;
  const acc = cond.accident.v === 'none' ? ['무사고', 'ok'] : cond.accident.v === 'yes' ? ['사고 이력 있음', 'warn'] : null;
  // 핵심 수치 세 칸: 주행거리·연식·배터리 SOH. SOH가 없으면 추정하지 않고 '점검 예정'
  const soh = v.ev?.soh, specs = [v.km != null && [html`${num(v.km)}<i>km</i>`, '주행거리'], v.year && [`${v.year}`, '연식'], v.fuel === '전기' && [soh != null ? html`${soh}<i>%</i>` : '점검 예정', '배터리 SOH', soh != null ? '' : 'none']].filter(Boolean);
  const mo = c.monthly();
  return html`<header class="sx__h sx__h--first"><p class="sx__l"><span>${v.make === 'Tesla' ? 'TESLA' : v.make}${v.year ? ` / ${v.year}` : ''}</span>${askButton(true)}</p>
      <h1 class="f1__m">${v.model}</h1><p class="f1__t"><span>${v.trim}</span>${v.extColor ? html`<span class="f1__c"><i style="background:${col ? (col.hex[1] ? `linear-gradient(90deg,${col.hex[0]} 50%,${col.hex[1]} 50%)` : col.hex[0]) : '#777'}"></i>${v.extColor}</span>` : ''}</p>
      ${c.tag ? html`<p class="f1__st ${c.wait ? 'is-wait' : ''}">${c.tag}</p>` : ''}</header>
    <div class="sx__b f1">
      <section class="gal f1__g" aria-label="차량 사진">${media.length ? html`<div class="gal__view"><div class="gal__track" tabindex="0" role="group" aria-label="사진 ${media.length}장">${media.map((m, i) => html`<button type="button" class="gal__item ${m.h > m.w || m.w > m.h * 1.55 ? 'is-tall' : ''}" data-i="${i}" aria-label="사진 ${i + 1} 크게 보기${photoLabel(m) ? `, ${photoLabel(m)}` : ''}"><img ${i ? raw('loading="lazy" decoding="async"') : raw('fetchpriority="high"')} ${m.ft >= 0 && m.fb <= 100 && m.w && m.h ? raw(`data-ft="${m.ft}" data-fb="${m.fb}" data-r="${m.h / m.w}"`) : ''} src="${m.m}" srcset="${m.s} 480w, ${m.m} 1080w" sizes="(min-width:900px) 560px, 100vw" alt="${fullName(v)} ${photoLabel(m)}" draggable="false">${m.actual ? '' : html`<span class="tag">예시 이미지</span>`}</button>`)}</div>
        <p class="gal__count" aria-hidden="true"><b>1</b> / ${media.length}${I.zoom}</p></div>` : html`<p class="gal__empty">사진 준비 중</p>`}</section>
      <div class="f1__p"><div class="f1__pl"><p class="f1__price">${was ? html`<s><span class="sr">이전 가격 </span>${num(was)}</s>` : ''}${v.price ? html`<b>${num(v.price)}</b>만원` : '가격 문의'}</p>${acc ? html`<p class="f1__tags"><span class="f1__acc is-${acc[1]}">${acc[1] === 'ok' ? I.ok : ''}${acc[0]}</span></p>` : ''}</div>${mo ? html`<button type="button" class="f1__mo" data-sh="cost" data-tab="loan"><small>예상 월 납입금</small><span>월 약 <b>${num(mo)}</b>만원${I.next}</span><span class="sr">, 계산 조건 보기</span></button>` : ''}</div>
      ${specs.length ? html`<dl class="f1__s">${specs.map(([x, l, t]) => html`<div class="${t ? `is-${t}` : ''}"><dt>${l}</dt><dd>${x}</dd></div>`)}</dl>` : ''}
      ${v.price ? html`<div class="f1__a"><button type="button" data-sh="cost">${I.won}구매비용</button><button type="button" data-fin="loan">${I.card}대출한도</button><button type="button" data-fin="ins">${I.shield}보험료 조회</button></div>` : ''}
      ${c.wait ? html`<p class="f1__wait">다른 고객과 계약을 협의 중입니다. 대기 문의만 가능해요.</p>` : ''}
    </div>`;
}

/* 02 대표가 고른 이유: 저장된 추천 문구와 등록 차량 데이터 */
const dealerMascot = new URL('../../assets/brand/partners-mascot.webp', import.meta.url).href;
function sWhy(c) {
  const { v, dealer, profile } = c;
  const lines = text => String(text || '').split(/\n+/).map(line => line.trim()).filter(Boolean);
  const note = lines(v.dealerNote), intro = lines(v.intro).filter(line => !/^[·•]/.test(line));
  const lead = note[0] || intro[0] || '';
  const story = [...new Set([...note, ...intro])].filter(line => line !== lead).join(' ');
  const copy = `${lead} ${story}`.replace(/\s+/g, '');
  const facts = [
    ...c.opts.map(o => o.name),
    v.condition?.accident?.v === 'none' && '무사고',
    v.ev?.soh != null && `배터리 SOH ${v.ev.soh}%`,
    v.km != null && `주행 ${num(v.km)}km`,
    v.year && `${v.year}년식`,
    v.extColor && `외장 ${v.extColor}`,
  ];
  const points = [...new Set(facts.filter(Boolean))].filter(point => !copy.includes(point.replace(/\s+/g, ''))).slice(0, 4);
  // 이름·직함: 운영관리 › 대표 프로필(공개 항목) 우선, 없으면 기존 판매자 정보
  const pick = key => String(profile?.[key] || dealer?.[key] || '').trim();
  const name = [pick('title'), pick('name')].filter(Boolean).join(' ');
  const photo = safeUrl(dealer?.photoUrl) || dealerMascot;
  return html`<header class="sx__h"><p class="sx__l">${EN.why}</p><h2>${TITLE.why}</h2></header>
    <div class="sx__b why2">
      <div class="why2__hero">
        <div class="why2__identity">
          <p class="why2__label">${c.home.brandName || 'PARTNERS'}</p>
          ${name ? html`<p class="why2__name">${name}</p>` : ''}
          ${lead ? html`<p class="why2__lead">${lead}</p>` : ''}
        </div>
        <img class="why2__portrait" data-src="${photo}" alt="" width="384" height="480" decoding="async">
      </div>
      ${lead || story ? html`<div class="why2__story">
        ${lead ? html`<p class="why2__full" hidden>${lead}</p>` : ''}
        ${story ? html`<p>${story}</p>` : ''}
      </div>` : ''}
      ${points.length ? html`<div class="why2__facts"><h3>이 차의 포인트</h3><ul class="why2__pt">${points.map(point => html`<li>${I.ok}<span>${point}</span></li>`)}</ul></div>` : ''}
    </div>`;
}

/* 03 주요 옵션(v3.82): 확인된 옵션만. 이 차 사진 > 같은 모델·세대 공통 사진 > 전 모델 공용 사진 > 미니멀 아이콘
   HIGHLIGHTS 핵심 최대 2(대표 지정 condition.optTop, 없으면 점수 자동) · EQUIPMENT 일반 최대 6 · 나머지는 전체 옵션 시트 */
function optList(c) {
  const { v, media, art } = c, g = genOf(v), own = media.filter(m => m.category === '주요 옵션');
  return rankOptions(confirmedOptions(v)).map(o => {
    const mine = own.find(m => m.note && (m.note.includes(o.text) || m.note.includes(o.name)));
    const lib = o.key && g && art?.[`${v.model}|${g}|${o.key}`];
    const img = mine ? mine.s : lib?.path ? fileUrl(lib.path) : optArt(o.key);
    return { ...o, img, ref: !mine && !!img, own: !!mine };
  });
}
// 이미지가 없을 때: 깨진 이미지·글자 상자 대신 종류별 미니멀 아이콘 하나
const OI = {
  chip: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v3M14 3v3M10 18v3M14 18v3M3 10h3M3 14h3M18 10h3M18 14h3"/>',
  seat: '<path d="M8 3.5h5l-1 9H7.5z"/><path d="M7.5 12.5h8.5l1 4H7"/><path d="M9 16.5l-1 4M15.5 16.5l1 4"/>',
  wheel: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2"/><path d="M3.8 10.5h6.4M13.8 10.5h6.4M12 14v6.5"/>',
  sky: '<path d="M4 9.5l8-5 8 5v9H4z"/><path d="M8 13.5h8"/>', sound: '<path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  bolt: '<path d="M13 3L5.5 13.5H11L10 21l7.5-10.5H12z"/>', air: '<path d="M3 8.5h11a2.5 2.5 0 1 0-2.5-2.5M3 12.5h15a2.5 2.5 0 1 1-2.5 2.5M3 16.5h7"/>',
  door: '<path d="M6 21V5.5L14 3v18M14 5h4v16M11 12.5v1"/>', dot: '<circle cx="12" cy="12" r="7.5"/><path d="M8.8 12.2l2.2 2.2 4.2-4.4"/>',
};
const OI_OF = { fsd: 'chip', eap: 'chip', basic: 'chip', hw3: 'chip', hw4: 'chip', hw25: 'chip', ryzen: 'chip', atom: 'chip', tegra: 'chip', mcu2: 'chip', pc: 'chip', rearscreen: 'chip',
  vent: 'seat', heat: 'seat', heatrear: 'seat', recline: 'seat', seat6: 'seat', seat7: 'seat', white: 'seat', cream: 'seat', wheel: 'wheel', heatwheel: 'wheel', yoke: 'wheel', adapt: 'wheel', air: 'wheel', tow: 'wheel',
  roof: 'sky', sunroof: 'sky', glass2: 'sky', ambient: 'sky', audio: 'sound', fusc: 'bolt', ccs: 'bolt', boost: 'bolt', heatpump: 'air', hepa: 'air', falcon: 'door', autodoor: 'door', ptg: 'door' };
// 이미지가 없는 소프트웨어·하드웨어 옵션은 빈 아이콘 대신 약자를 크게(EAP·FSD·HW4 등)
const OPT_CODE = { fsd: 'FSD', eap: 'EAP', basic: 'AP', hw3: 'HW3', hw4: 'HW4', hw25: 'HW2.5', mcu2: 'MCU2', atom: 'ATOM', tegra: 'TEGRA' };
const optFig = (o, lazy, mixed) => html`<figure>${o.img ? html`<img ${raw(lazy ? `src="${o.img}" loading="lazy"` : `data-src="${o.img}"`)} alt="" decoding="async">` : OPT_CODE[o.key] ? html`<i class="op__ic op__cd"><span>${svg(OI[OI_OF[o.key] || 'dot'])}</span><b>${OPT_CODE[o.key]}</b></i>` : html`<i class="op__ic">${svg(OI[OI_OF[o.key] || 'dot'])}</i>`}${mixed && o.own ? html`<em>이 차량</em>` : ''}</figure>`;
const OPT_EQ = 6;
function sOpts(c) {
  const { top, rest, perk } = c.hl, eq = rest.slice(0, OPT_EQ), mixed = c.opts.some(o => o.ref) && c.opts.some(o => o.own);
  const ref = c.opts.some(o => o.ref) ? html`<small>${mixed ? '표시 없는 이미지는 참고용' : '이미지는 참고용'}</small>` : '';
  return html`<header class="sx__h"><p class="sx__l"><span>${EN.opts}</span><span class="sx__r op__ask">${askBtn()}</span></p><h2>${TITLE.opts}</h2></header>
    <div class="sx__b op">
      ${top.length ? html`<section class="op__s"><p class="op__k"><span>HIGHLIGHTS</span><i></i>${ref}</p>
        <ul class="op__hl ${top.length === 1 ? 'is-one' : ''}">${top.map(o => html`<li>${optFig(o, false, mixed)}<div><b>${o.name}</b>${perk(o) ? html`<span>${perk(o)}</span>` : ''}</div></li>`)}</ul></section>` : ''}
      ${eq.length ? html`<section class="op__s op__s--eq"><p class="op__k"><span>EQUIPMENT</span><i></i>${top.length ? '' : ref}</p>
        <ul class="op__eq" data-fit>${eq.map(o => html`<li>${optFig(o, false, mixed)}<b>${o.name}</b></li>`)}</ul></section>` : ''}
      <button type="button" class="op__all" data-sh="opts" data-more data-extra="${rest.length - eq.length}" hidden><span><b>전체 옵션 보기</b><small>적용 옵션 ${c.opts.length}개</small></span><em></em>${I.next}</button>
    </div>`;
}
/* 04 영상: 등록된 영상만. 누르기 전에는 재생기를 불러오지 않는다 */
export function videoList(v) {
  const first = safeUrl(v.videoUrl) ? [{ url: safeUrl(v.videoUrl), title: v.videoTitle || '', model: v.videoKind === 'model' }] : [];
  const more = String(v.videoMore || '').split(/\n+/).map(s => { const [a, b] = s.includes('|') ? s.split('|') : ['', s]; return { url: safeUrl(b.trim()), title: a.trim(), model: false }; }).filter(x => x.url);
  return [...first, ...more].map(x => ({ ...x, yt: ytId(x.url) }));
}
const thumb = x => x.poster || (x.yt ? `https://i.ytimg.com/vi/${x.yt}/hqdefault.jpg` : '');
function sVideo(c) {
  const [main, ...rest] = c.videos, name = x => x.title || (x.model ? `${c.v.model} 모델 소개` : '차량 소개 영상');
  return html`${head('video', c.n, c.total)}<div class="sx__b vd">
    <button type="button" class="vd__main" data-vid="0" aria-label="${name(main)} 재생">${thumb(main) ? html`<img data-src="${thumb(main)}" alt="">` : ''}<i>${I.play}</i></button>
    <p class="vd__t">${name(main)}${main.model ? html`<small>다른 차량을 촬영한 모델 소개 영상입니다.</small>` : ''}</p>
    ${rest.length ? html`<ul class="vd__l" data-fit>${rest.map((x, i) => html`<li><button type="button" data-vid="${i + 1}"><span>${thumb(x) ? html`<img data-src="${thumb(x)}" alt="">` : ''}<i>${I.play}</i></span><b>${name(x)}</b></button></li>`)}</ul><button type="button" class="sx__more" data-sh="video" data-more hidden>전체 영상 보기 <span></span></button>` : ''}</div>`;
}

/* 05 대표 직접 점검: PARTNERS REPORT를 공개한 경우만. 미확인은 미확인으로 */
const CHECK8 = [['battery', '배터리'], ['charging', '충전'], ['exterior', '외관'], ['interior', '실내'], ['driving', '주행'], ['electronics', '전자장치'], ['tire', '소모품'], ['software', '소프트웨어']];
const ST = { ok: ['양호', 'ok', I.ok], fair: ['보통', 'fair', I.dot], note: ['특이사항', 'warn', I.warn], check: ['특이사항', 'warn', I.warn], unknown: ['미확인', 'unk', I.dash] };
const stOf = s => ST[s] || ST.unknown;
/* 탑뷰 진단: 차종·세대 이미지와 좌표(inspect-map.js)가 있을 때. 위치는 영역 단위로만 표시하고, 개별 흠집은 임의 부위에 찍지 않는다 */
const TONES = ['ok', 'fair', 'warn', 'unk'], TONE_T = { ok: '양호', fair: '보통', warn: '특이사항', unk: '미확인' };
const DXI = {
  battery: svg('<rect x="3" y="8" width="16" height="9" rx="2"/><path d="M21 11v3M7 11v3M10.5 11v3"/>'), charging: svg('<path d="M13 3L6 13h5l-1 8 7-10h-5z"/>'),
  exterior: svg('<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/>'), interior: svg('<path d="M8 4v9h8M7.5 13L6 19h11"/>'),
  driving: svg('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2"/><path d="M3.8 10.5h6.4M13.8 10.5h6.4M12 14v6.5"/>'), electronics: svg('<rect x="3.5" y="5" width="17" height="11" rx="1.5"/><path d="M9 20h6M12 16v4"/>'),
  tire: svg('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/>'), software: svg('<path d="M12 4v10M8 10.5l4 4 4-4M5 19h14"/>'),
};
function sCheck(c) {
  const map = inspectMap(c.v.model, genOf(c.v));
  if (!map || (!map.img && !c.mock)) return sCheckList(c);
  const R = c.rep, it = R.items || {}, G = map.w * .07;
  const list = CHECK8.map(([k, l]) => { const x = it[k] || {}, tone = stOf(x.s)[1]; return { k, l, tone, t: TONE_T[tone], note: x.note || '' }; });
  const on = list.filter(x => map.points[x.k]).map(x => ({ ...x, ...map.points[x.k] })), off = list.filter(x => !map.points[x.k]);
  const cnt = t => list.filter(x => x.tone === t).length;
  return html`${head('check', c.n, c.total)}<div class="sx__b dx">
    <p class="dx__by">${[R.checker || c.dealer?.name, R.checkedAt && `${R.checkedAt} 점검`].filter(Boolean).join(' · ')}</p>
    <div class="dx__stage"><div class="dx__car" style="--ar:${(map.w / map.h).toFixed(4)}">
      ${map.img ? html`<img src="${map.img}" alt="" width="${map.w}" height="${map.h}" decoding="async">` : html`<div class="dx__ph"><b>${map.name}</b><span>탑뷰 이미지<br>준비 중</span></div>`}
      <svg viewBox="0 0 ${map.w} ${map.h}" aria-hidden="true">${on.map(p => { const X = p.x * map.w / 100, Y = p.y * map.h / 100; return html`<g class="is-${p.tone}"><path class="dx__ln" d="M${X} ${Y}H${p.side === 'l' ? -G : map.w + G}"/><path class="dx__dot dx__dot--bg" d="M${X} ${Y}h.01"/><path class="dx__dot" d="M${X} ${Y}h.01"/></g>`; })}</svg>
      ${on.map(p => html`<span class="dx__hit" style="left:${p.x}%;top:${p.y}%" data-dx="${p.k}"></span><button type="button" class="dx__p dx__p--${p.side} is-${p.tone}" style="top:${p.y}%" data-dx="${p.k}"><b>${p.l}</b><em>${p.t}</em>${p.note ? html`<small>${p.note}</small>` : ''}</button>`)}
    </div></div>
    ${off.length ? html`<ul class="dx__ic" style="--n:${off.length}">${off.map(x => html`<li><button type="button" class="is-${x.tone}" data-dx="${x.k}"><span>${DXI[x.k]}</span><b>${x.l}</b><em>${x.t}</em></button></li>`)}</ul>` : ''}
    <div class="dx__sum"><p class="dx__bar" role="img" aria-label="${TONES.map(t => `${TONE_T[t]} ${cnt(t)}`).join(', ')}">${TONES.filter(cnt).map(t => html`<i class="is-${t}" style="flex:${cnt(t)}"></i>`)}</p>
      <ul class="dx__cnt">${TONES.map(t => html`<li class="is-${t}"><span>${TONE_T[t]}</span><b>${cnt(t)}</b></li>`)}</ul></div>
    <button type="button" class="sx__more" data-sh="check">전체 점검 결과 보기</button>
    <p class="sx__fine">법정 성능·상태점검과 별개인 자체 점검입니다. 차량 이미지는 위치 안내용 ${map.name} 모델 이미지로, 이 차량의 사진이 아닙니다.</p></div>`;
}
function sCheckList(c) {
  const R = c.rep, it = R.items || {}, d = c.dealer, sum = R.summary || String(R.pros || '').split(/\n+/)[0] || '';
  // 특이사항을 먼저 보여 준다
  const list = CHECK8.map(([k, l]) => ({ k, l, ...(it[k] || { s: 'unknown', note: '' }) })).sort((a, b) => (stOf(b.s)[1] === 'warn') - (stOf(a.s)[1] === 'warn'));
  return html`${head('check', c.n, c.total)}<div class="sx__b ck2">
    <p class="ck2__by">${d?.photoUrl ? html`<img src="${d.photoUrl}" alt="" width="36" height="36" loading="lazy">` : ''}<span>${[R.checker || d?.name, R.checkedAt && `${R.checkedAt} 점검`].filter(Boolean).join(' · ')}</span></p>
    <ul class="ck2__g" data-fit>${list.map(x => { const [t, tone, ic] = stOf(x.s); return html`<li class="is-${tone}"><span>${ic}</span><b>${x.l}</b><em>${t}</em>${x.note ? html`<small>${x.note}</small>` : ''}</li>`; })}</ul>
    ${sum ? html`<p class="ck2__sum">${sum}</p>` : ''}
    <p class="sx__fine">법정 성능·상태점검기록부와 별개인 PARTNERS 자체 점검입니다.</p>
    <button type="button" class="sx__more" data-sh="check">전체 점검 결과</button></div>`;
}

/* 06 차량 과거이력: 확인한 값과 미확인을 구분한다. 외부 조회를 흉내 내지 않는다 */
function histCells(v) {
  const c = v.condition, l = v.legal || {}, H = k => c[k].v;
  const ins = H('insurance') === 'none' ? ['보험처리 없음', 'ok'] : ok(l.insCount) || ok(l.insAmount) ? [[ok(l.insCount) && `${l.insCount}건`, ok(l.insAmount) && `${num(l.insAmount)}만원`].filter(Boolean).join(' · '), 'warn'] : H('insurance') === 'yes' ? ['있음', 'warn'] : ['미확인', 'unk'];
  const acc = H('accident') === 'none' ? ['무사고', 'ok'] : H('accident') === 'yes' ? [c.accident.note || '사고 이력 있음', 'warn'] : ['미확인', 'unk'];
  const special = ['flood', 'total', 'usage'], bad = special.filter(k => H(k) === 'yes'), known = special.filter(k => !unk(H(k)));
  const sp = bad.length ? [bad.map(k => HISTORY[k].replace(' 이력', '')).join(' · ') + ' 있음', 'warn'] : known.length === special.length ? ['침수·전손·영업용 없음', 'ok'] : known.length ? [`${known.map(k => HISTORY[k].replace(' 이력', '')).join('·')} 없음`, 'ok'] : ['미확인', 'unk'];
  const own = Number.isInteger(l.owners) && l.owners >= 0 ? [l.owners <= 1 ? '1인 소유' : `${l.owners - 1}회 변경`, 'ok'] : ['미확인', 'unk'];
  return [['사고 이력', ...acc], ['보험처리', ...ins], ['소유자 변경', ...own], ['특수 용도·침수', ...sp], ['운행 기간', since(v.firstReg) || '미확인', since(v.firstReg) ? '' : 'unk'], ['등록 지역', l.region || '미확인', l.region ? '' : 'unk']];
}
function sHist(c) {
  const l = c.v.legal || {}, insDoc = c.docs.find(d => /보험|이력/.test(d.kind)), cells = histCells(c.v);
  // 핵심(사고 이력·운행 기간)은 크게, 확인된 나머지는 한 줄씩, 미확인은 한 줄로 묶는다(빈 값을 나열하지 않는다)
  const key = cells.filter(x => ['사고 이력', '운행 기간'].includes(x[0])), rest = cells.filter(x => !key.includes(x)), docs = docRows(c).filter(r => r.list.length || r.url);
  const known = rest.filter(x => x[2] !== 'unk'), unknown = rest.filter(x => x[2] === 'unk').map(x => x[0].replace(' 변경', '').replace('·침수', ''));
  const src = [l.histSrc, l.histAt && `${l.histAt} 기준`].filter(Boolean).join(' · ');
  return html`${head('hist', c.n, c.total)}<div class="sx__b hs">
    <dl class="hs__k">${key.map(([k, t, tone]) => html`<div class="${tone ? `is-${tone}` : ''}"><dt>${k}</dt><dd>${t}</dd></div>`)}</dl>
    ${histLine(c)}
    ${known.length ? html`<dl class="hs__r">${known.map(([k, t, tone]) => html`<div class="${tone ? `is-${tone}` : ''}"><dt>${k}</dt><dd>${t}</dd></div>`)}</dl>` : ''}
    ${unknown.length ? html`<button type="button" class="hs__unk" data-sh="hist"><span>미확인</span><b>${unknown.join(' · ')}</b>${I.next}</button>` : ''}
    ${src ? html`<p class="sx__fine">${src}</p>` : ''}
    <div class="sx__two"><button type="button" class="sx__more" data-sh="hist">전체 과거이력</button><button type="button" class="sx__more" ${insDoc ? html`data-doc="${insDoc.id}"` : html`data-sh="ins"`}>전체 보험이력</button></div>
    ${docs.length ? html`<div class="hs__dc"><p class="hs__dt">공식 증빙자료</p><ul class="dc__l" data-fit>${docs.map(docItem)}</ul>
      <button type="button" class="hs__more" data-sh="docs" data-more hidden>전체 증빙자료 <span></span></button></div>` : ''}</div>`;
}
/* 운행 타임라인: 최초 등록 → 성능점검 → 대표 직접 점검 → 지금(주행거리·연평균). 등록된 날짜·값만 쓰고 추정하지 않는다. 남는 세로 공간을 채운다 */
const ymd = d => String(d || '').slice(0, 10).replace(/-/g, '.');
function histLine(c) {
  const v = c.v, m = /^(\d{4})-(\d{2})/.exec(v.firstReg || ''), ev = [];
  if (m) ev.push(['최초 등록', ymd(v.firstReg)]);
  const insp = c.docs.find(d => /성능|상태점검/.test(d.kind) && d.date); if (insp) ev.push(['성능·상태점검', ymd(insp.date)]);
  if (c.rep?.checkedAt) ev.push(['대표 직접 점검', ymd(c.rep.checkedAt)]);
  const mo = m ? (new Date().getFullYear() - m[1]) * 12 + new Date().getMonth() + 1 - m[2] : 0, y = v.km > 0 && mo >= 6 ? v.km / mo * 12 : 0;
  const per = y >= 10000 ? `${(Math.round(y / 1000) / 10).toLocaleString('ko-KR')}만` : num(Math.round(y / 100) * 100);
  if (v.km > 0) ev.push(['지금', html`${num(v.km)}km${y ? html`<small>연평균 약 ${per}km</small>` : ''}`, 'now']);
  if (ev.length < 2) return '';
  return html`<ol class="hs__tl" style="--n:${ev.length}">${ev.sort((a, b) => a[2] ? 1 : b[2] ? -1 : String(a[1]).localeCompare(String(b[1]))).map(([k, t, now], i) => html`<li class="${now ? 'is-now' : ''}" style="--i:${i}"><span>${k}</span><b>${t}</b></li>`)}</ol>`;
}

/* 공식 증빙자료(과거이력 아래): 공개로 올린 문서·외부 열람 주소만. 문서 이름은 등록한 제목 그대로(종류를 만들어 붙이지 않음) */
const DOC_ORDER = [/성능|상태점검/, /보험/, /등록/, /배터리/, /정비|수리/];
function docRows(c) {
  const insp = safeUrl(c.v.legal?.inspectionUrl), rank = d => { const i = DOC_ORDER.findIndex(re => re.test(`${d.kind || ''} ${d.title || ''}`)); return i < 0 ? DOC_ORDER.length : i; };
  const list = [...c.docs].sort((a, b) => rank(a) - rank(b)).map(d => ({ t: d.title || d.kind || '증빙자료', list: [d] }));
  return [...(insp && !c.docs.some(d => rank(d) === 0) ? [{ t: '성능·상태점검기록부', list: [], url: insp }] : []), ...list];
}
const docItem = r => { const d = r.list[0]; return html`<li><span class="dc__i">${I.doc}</span><span><b>${r.t}</b>${d?.date ? html`<small>${d.date} 기준</small>` : ''}</span>${d ? html`<button type="button" data-doc="${d.id}">열람</button>` : html`<a href="${r.url}" target="_blank" rel="noopener">열람</a>`}</li>`; };

/* 08 차량 상세정보: 매물등록 데이터 그대로. 확인된 값만 */
function specRows(v, all) {
  const ev = v.fuel === '전기' ? v.ev : {}, t = v.tesla || {}, l = v.legal || {};
  const base = [['모델', fullName(v)], ['연식', v.year && `${v.year}년`], ['최초 등록일', v.firstReg], ['주행거리', v.km == null ? '' : km(v.km)], ['구동 방식', v.drive], ['외장 색상', v.extColor], ['내장 색상', v.intColor],
    ['배터리 건강도', ev.soh != null && `${ev.soh}%${ev.sohDate ? ` (${ev.sohDate})` : ''}`], ['완충 주행거리', ev.range > 0 && `약 ${num(ev.range)}km`],
    ['주행 보조 하드웨어', !unk(t.hw) && HW[t.hw]], ['오토파일럿', !unk(t.ap) && AP[t.ap]], ['배터리 보증', ev.warranty]];
  if (!all) return base;
  return [...base, ['연료', v.fuel], ['진단 방법', ev.soh != null && ev.sohMethod], ['충전 특이사항', ev.charging], ['소프트웨어 적용', ['eap', 'fsd'].includes(t.ap) && !unk(t.applied) && YN[t.applied]], ['소프트웨어 이전', ['eap', 'fsd'].includes(t.ap) && !unk(t.transfer) && YN[t.transfer]], ['하드웨어 참고', t.hwNote], ['테슬라 참고', t.note],
    ['관리번호', v.stockNo], ['차량번호', l.showPlate && l.plate], ['압류·저당', !unk(l.lien) && LIEN[l.lien] + (l.lienNote ? ` (${l.lienNote})` : '')], ['제시신고번호', l.presentationNo], ['성능점검기록부 번호', l.inspectionNo], ['매매 유형', l.saleType && SALETYPE[l.saleType] + (l.saleTypeNote ? ` (${l.saleTypeNote})` : '')], ['정보 수정일', dateText(v.updatedAt)]];
}
// 화면에 들어올 때 숫자가 0부터 차오른다(막대와 같은 속도). 동작 줄이기면 그대로 둔다
function countUp(sec) {
  const els = $$('[data-count]', sec); if (!els.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const t0 = performance.now() + 200, D = 900, ease = x => 1 - Math.pow(1 - x, 3);
  els.forEach(e => { e.textContent = '0'; });
  const step = t => { const q = Math.max(0, Math.min(1, (t - t0) / D)); els.forEach(e => { e.textContent = num(Math.round(+e.dataset.count * ease(q))); }); if (q < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
// 남는 세로 공간은 고객이 가장 많이 묻는 배터리 건강도·완충 주행거리를 크게 보여 준다(확인된 값만). 공간이 좁으면 숨기고 아래 목록 줄로 보여 준다
function specBat({ v }) {
  const ev = v.fuel === '전기' ? v.ev || {} : {}, soh = Number.isFinite(ev.soh) ? ev.soh : null, rg = ev.range > 0 ? ev.range : 0;
  if (soh == null && !rg) return '';
  const rgRow = html`<div class="sp__br"><span>완충 주행거리</span><b>약 <span data-count="${rg}">${num(rg)}</span><small>km</small></b></div>`;
  return html`<section class="sp__bt" aria-label="배터리">
    ${soh != null ? html`<div class="sp__bs"><span>배터리 건강도</span><b><span data-count="${soh}">${soh}</span><small>%</small></b></div><div class="sp__bb" aria-hidden="true" style="--w:${Math.max(0, Math.min(100, soh))}%"><i></i><b></b></div>` : ''}
    ${rg ? rgRow : ''}${ev.sohDate && soh != null ? html`<p class="sp__bd">${ev.sohDate} 진단 기준</p>` : ''}</section>`;
}
const chip = (list, code, name) => { const c = list.find(x => x.code === code); return name ? html`<span class="sp__c">${c ? html`<i style="background:${c.hex[1] ? `linear-gradient(90deg,${c.hex[0]} 50%,${c.hex[1]} 50%)` : c.hex[0]}"></i>` : ''}${name}</span>` : ''; };
function sSpec(c) {
  const v = c.v, hide = new Set(['모델', '연식', '주행거리', '구동 방식', '외장 색상', '내장 색상']);
  const key = [[v.km == null ? '' : html`${num(v.km)}<small>km</small>`, '주행거리'], [v.year ? html`${v.year}<small>년식</small>` : '', '연식'], [v.drive ? driveShort(v.drive) : '', '구동 방식']].filter(x => x[0]);
  const rows = [...specRows(v).filter(([k]) => !hide.has(k)).slice(0, 1), ['외장 색상', chip(EXT_COLORS, v.extColorCode, v.extColor)], ['내장 색상', chip(INT_COLORS, v.intColorCode, v.intColor)], ...specRows(v).filter(([k]) => !hide.has(k)).slice(1)];
  return html`${head('spec', c.n, c.total)}<div class="sx__b sp">
    <p class="sp__m"><b>${v.model}</b>${v.trim ? html`<span>${v.trim}</span>` : ''}</p>
    ${specBat(c)}
    ${key.length ? html`<dl class="sp__k" style="--n:${key.length}">${key.map(([x, k]) => html`<div><dd>${x}</dd><dt>${k}</dt></div>`)}</dl>` : ''}
    <dl class="sp__l" data-fit>${rows.map(([k, x]) => /^(배터리 건강도|완충 주행거리)$/.test(k) && x ? html`<div data-bat><dt>${k}</dt><dd>${x}</dd></div>` : row(k, x))}</dl>
    <div class="sx__two"><button type="button" class="sx__more" data-sh="spec">전체 제원·법정 고지</button><button type="button" class="sx__more" data-cmp aria-pressed="false">비교 담기</button></div></div>`;
}

/* 한눈에 보는 시세: 공개된 비교 자료(3대 이상·60일 이내)만 쓴다. 중앙값 | 판매가격 직접 비교 → 구간 그래프 → 구매 가치(B안).
   가격대(PREMIUM·BALANCED·SMART)에 따라 강조색과 아래 제목만 바뀐다. 비싸다는 사실만으로 품질을 말하지 않는다 */
function sPrice(c) {
  const { v, eval: e } = c, d = e.level === 'none' ? null : diffText(e), tier = tierOf(e), T = TIERS[tier], items = valueItems(c, tier);
  const sign = !d ? '' : e.delta < 0 ? '−' : e.delta > 0 ? '+' : '', pct = d ? Math.round(Math.abs(e.delta) / e.ref * 1000) / 10 : 0;
  const showVal = items.length || (tier === 'premium' && v.priceWhy);
  return html`${head('price', c.n, c.total)}<div class="sx__b pc ${tier ? `is-${tier}` : ''}">
    <div class="pc__mv">${d ? html`<div class="pc__vs"><div><p class="pc__label">유사 매물 중앙값</p><p class="pc__ref"><b>${num(Math.round(e.ref))}</b><span>만원</span></p></div>
        <div class="pc__me"><p class="pc__label">PARTNERS 판매가격</p><p class="pc__price"><b>${num(v.price)}</b><span>만원</span></p></div></div>
      <p class="pc__delta"><span>중앙값 대비</span><b>${sign}${num(Math.abs(e.diff))}만원</b><em>${sign}${num(pct)}%</em><i>${T.en}</i></p>
      ${gauge(v.price, e)}
      <button type="button" class="pc__src" data-sh="value" aria-label="비교 기준과 분석 상세 보기"><span>비교 ${num(e.n)}대 · ${e.asOf} 조사 · ${e.kind === 'deal' ? '실거래가' : '매물 호가'} 기준</span>${I.next}</button>`
      : html`<div class="pc__me"><p class="pc__label">PARTNERS 판매가격</p><p class="pc__price">${v.price > 0 ? html`<b>${num(v.price)}</b><span>만원</span>` : html`<b>가격 문의</b>`}</p></div>
      <p class="pc__note">시세를 비교할 자료가 아직 충분하지 않아요.</p>`}</div>
    ${showVal ? html`<div class="pc__val"><p class="pc__en">${T ? T.why : 'KEY VALUE'}</p><h3>${T ? T.title : '확인된 구매 가치'}</h3>
      ${items.length ? html`<ul class="pv" style="--n:${items.length}">${items.map(x => html`<li><p class="pv__l">${I[x.i]}<span>${x.l}</span></p><b>${x.t}</b><small>${x.s}</small></li>`)}</ul>` : ''}
      ${tier === 'premium' && v.priceWhy ? html`<p class="pc__why"><span>대표</span>${v.priceWhy}</p>` : ''}</div>` : ''}
    <button type="button" class="pc__cmp" data-sh="vcmp">${I.scale}유사 매물 비교하기${I.next}</button></div>`;
}
/* 구매 가치 최대 3개: 확인된 값만. 순서 = 가격대 항목 → 비교 매물 대비 실제 차이(주행·연식) → 트림·소프트웨어·이력·관리 상태. 예시 문구·추정 없음 */
function valueItems(c, tier) {
  const { v, eval: e } = c, val = e.val || {}, t = v.tesla || {}, ev = v.fuel === '전기' ? v.ev || {} : {}, l = v.legal || {}, out = [];
  const add = (i, l2, tx, s2) => out.push({ i, l: l2, t: tx, s: s2 });
  if (tier === 'smart') add('vwon', '가격 경쟁력', `${num(Math.abs(e.diff))}만원`, '중앙값 대비 절감');
  if (tier === 'balanced') { const p = Math.round(e.delta / e.ref * 1000) / 10; add('vwon', '가격 수준', `${p > 0 ? '+' : p < 0 ? '−' : ''}${num(Math.abs(p))}%`, '중앙값 대비'); }
  if (tier && v.km != null && val.kmMed > 0 && v.km <= val.kmMed * 0.8) add('vkm', '주행거리', `${num(v.km)}km`, '중앙값보다 적음');
  if (tier && v.year && val.yearMed && v.year > val.yearMed) add('vyear', '연식', `${v.year}년식`, '비교 매물보다 최신');
  const perf = /\b(Performance|Plaid)\b/i.exec(v.trim || ''); if (perf) add('vperf', '주행 성능', perf[1][0].toUpperCase() + perf[1].slice(1).toLowerCase(), '고성능 트림');
  if (['fsd', 'eap'].includes(t.ap) && t.applied === 'yes') add('vsw', '소프트웨어', t.ap.toUpperCase(), '추가 옵션 포함');
  if (v.condition?.accident?.v === 'none') add('vok', '차량 이력', '무사고', '사고 이력 확인');
  if (l.owners === 1) add('vown', '소유 이력', '1인 소유', '소유자 변경 없음');
  if (c.rep) add('vok', '관리 상태', '대표 직접 점검', c.rep.checkedAt ? `${c.rep.checkedAt} 점검` : '점검 결과 공개');
  if (ev.soh != null) add('vbat', '배터리', `SOH ${num(ev.soh)}%`, ev.sohDate ? `${ev.sohDate} 측정` : '등록된 측정값');
  return out.slice(0, 3);
}
/* ASK PARTNERS: 데이터로 바로 답하는 질문 + 공개한 답. 자유 질문은 켜 둔 경우에만 AI, 아니면 대표에게 */
// 처음 화면(창 안): 도우미 인사(어떤 차인지) → (AI 켜짐) 용도 고르기 → 자주 묻는 질문(오른쪽에 이 차 값 미리 보기) → 아래 고정 입력창
const askRows = (c, list) => html`<ul class="ak__l">${list.map(x => { const p = x.pre ? '' : peek(x.k, c); return html`<li><button type="button" data-q="${x.k}"><span>${x.q}</span>${p ? html`<em>${p}</em>` : ''}${I.next}</button></li>`; })}</ul>`;
const USES = [['출퇴근', '출퇴근용으로 이 차 어떤가요?'], ['가족용', '가족과 함께 타기에 어떤가요?'], ['장거리 여행', '장거리 여행에 잘 맞을까요?'], ['첫 테슬라', '테슬라가 처음인데 괜찮을까요?']];
const askHome = c => { const v = c.v; return html`<div class="ab"><span class="ab__av">${I.ai}</span><div class="ab__b">
    <p>안녕하세요. 이 <b>${fullName(v)}</b>에 대해 궁금한 걸 편하게 물어보세요.</p>
    <p class="ab__s">등록된 정보로만 답하고, 좋은 점과 확인할 점을 함께 말씀드려요.</p></div></div>
  ${c.live ? html`<p class="ak__h">어떤 용도로 보고 계세요?</p><div class="ak__use">${USES.map(([l, q]) => html`<button type="button" data-use="${q}">${l}</button>`)}</div>` : ''}
  <p class="ak__h">자주 묻는 질문</p>${askRows(c, questions(c))}`; };

const BUILD = { price: sPrice, first: sFirst, why: sWhy, opts: sOpts, video: sVideo, check: sCheck, hist: sHist, spec: sSpec };

/* ---------- 그리기 ---------- */
export function renderSnap(root, data, opt = {}) {
  const { vehicle: v, media, dealer, profile, home = {}, hot, cost, report, docs = [], art } = data;
  const wait = v.status === 'contract', LT = data.rate && typeof data.rate === 'object' ? data.rate : loanTerms(cost);
  const tag = [wait ? '계약 진행 중' : '', !wait && hot === 'rising' && '관심 증가', !wait && hot === 'steady' && '꾸준한 관심'].filter(Boolean).join(' · ');
  const S = root._cs ||= { pay: 'loan', down: LT.down, months: LT.months };
  // 외부 조회 서비스에 다녀온 경우(같은 탭으로 돌아와 새로 그려짐): 보던 화면과 계산 조건을 되살린다
  const resumed = !opt.preview && readPlan(v.id)?.out ? readPlan(v.id) : null;
  if (resumed) { donePlan(); Object.assign(S, { pay: resumed.pay === 'cash' ? 'cash' : 'loan', down: +resumed.down || S.down, months: LOAN_MONTHS.includes(+resumed.months) ? +resumed.months : S.months }); if (resumed.sec != null) root.dataset.sec = resumed.sec; track('cta', { page: 'purchase_plan_resume', v: v.id }); }
  if (!DOWNS.includes(S.down)) S.down = DOWNS.reduce((a, x) => Math.abs(x - S.down) < Math.abs(a - S.down) ? x : a, 30);
  const calc = () => {
    if (!v.price) return null;
    const rate = LT.rates[S.months] ?? LT.rate, ci = costItems(v, cost), cash = S.pay === 'cash' || S.down >= 100;
    const p = cash ? null : loanPlan({ price: v.price, down: v.price * S.down / 100, rate, months: S.months });
    return { ...ci, rate, cash, pay: p ? Math.round(p.pay) : 0, principal: p ? Math.round(p.principal) : 0, interest: p ? Math.round(p.interest) : 0 };
  };
  const ctx = { v, media, dealer, profile, home, art, wait, tag, docs, mock: !!opt.preview || demo, rep: report?.published ? report : null, opts: [], videos: videoList(v), eval: evaluate(v.price, data.value), qa: null, live: home.askLive === true };
  ctx.opts = optList(ctx); ctx.hl = splitHighlights(v, ctx.opts);
  ctx.monthly = () => { if (!v.price) return 0; const rate = LT.rates[LT.months] ?? LT.rate; return Math.round(loanPlan({ price: v.price, down: v.price * LT.down / 100, rate, months: LT.months }).pay); };
  ctx.fixture = opt.preview ? opt.fixture : null;
  if (ctx.fixture) ctx.videos.forEach(video => { video.poster = media[0]?.s; });
  // 순서·노출 조건은 SECTION_ORDER 한 곳에서만 정한다(고객 화면·개발 미리보기 공통)
  const show = { why: !!(v.dealerNote || v.intro), opts: !!ctx.opts.length, video: !!ctx.videos.length, check: !!ctx.rep };
  const keys = SECTION_ORDER.filter(k => show[k] !== false);
  ctx.keys = keys;
  ctx.total = keys.length;
  const c = contactLinks(dealer, home), form = home.formsOpen === true;

  const previous = keys.indexOf($('.sx:not([inert])', root)?.dataset.k);
  set(root, html`<article class="cd" data-sold="0"><div class="cd__vp"><div class="cd__tr">${keys.map((k, i) => html`<section class="sx sx--${k}" data-k="${k}" aria-label="${TOC[k]}" ${i ? raw('aria-hidden="true" inert') : ''}>${BUILD[k]({ ...ctx, n: i + 1 })}
      ${keys[i + 1] ? html`<button type="button" class="sx__nx" data-next aria-label="다음: ${TOC[keys[i + 1]]}">${k === 'why' || k === 'opts' ? html`<span>${TOC[keys[i + 1]]}</span>` : ''}${I.down}</button>` : i ? html`<button type="button" class="sx__nx sx__top" data-top aria-label="맨 위로">${I.upc}<span>맨 위로</span></button>` : ''}</section>`)}</div></div>
    <nav class="cta" aria-label="구매 버튼"><button type="button" class="cta__sub" data-ask="consult">${I.chat}<span>${wait ? '대기 문의' : '상담하기'}</span></button><button type="button" class="cta__sub" data-visit ${wait ? raw('disabled') : ''}>${I.cal}<span>방문예약</span></button>${wait ? html`<button type="button" class="cta__buy" data-buy disabled>계약 진행 중</button>` : html`<button type="button" class="cta__buy" data-buy aria-label="바로구매"><span class="cta__trail" aria-hidden="true"><span class="cta__mark">PARTNERS</span></span><span class="cta__knob" aria-hidden="true">${I.next}<i class="cta__ok">${I.ok}</i></span><span class="cta__lbl" aria-hidden="true">바로구매</span><span class="cta__arw" aria-hidden="true">${I.next}${I.next}</span></button>`}</nav></article>`);
  const buyBtn = root.querySelector('.cta__buy'); if (buyBtn && !buyBtn.disabled) slideBuy(buyBtn, () => {
    if (!opt.preview) track('cta', { page: 'purchase_slider_complete', v: v.id });
  });

  const secs = $$('.sx', root), tr = $('.cd__tr', root), vp = $('.cd__vp', root);
  let cur = previous >= 0 ? previous : Math.min(+root.dataset.sec || 0, keys.length - 1), lock = 0;
  root.dataset.sec = cur;
  const place = anim => { tr.style.transition = anim && !calm() ? 'transform .38s cubic-bezier(.22,.7,.2,1)' : 'none'; tr.style.transform = `translate3d(0,${-cur * vp.clientHeight}px,0)`; };
  // 다음 화면의 사진만 미리 받는다
  const load = i => [i, i + 1].forEach(k => { if (!secs[k]) return; $$('img[data-src]', secs[k]).forEach(im => { im.src = im.dataset.src; im.removeAttribute('data-src'); }); });
  const go = (n, how) => {
    n = Math.max(0, Math.min(keys.length - 1, n)); if (n === cur) return;
    dwellMove(); cur = n; root.dataset.sec = n; lock = Date.now(); place(how !== 'jump');
    secs.forEach((s, k) => { s.inert = k !== n; s.setAttribute('aria-hidden', k !== n); });
    load(n); countUp(secs[n]); if (!opt.preview) trackOnce('sec', `${v.id}:${n}`, { page: `car:${keys[n]}`, v: v.id, n: n + 1 });
  };
  root._go = go;
  if (!document.getElementById('cd-ai-g')) document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="cd-ai-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F3E6C2"/><stop offset=".55" stop-color="#D4B87A"/><stop offset="1" stop-color="#A8884E"/></linearGradient></defs></svg>');
  // 처음 온 기기에서 한 번만: '물어보기' 버튼 아래 말풍선(4초, 누르면 바로 닫힘)
  try { const r0 = $('.sx--first .sx__r', root); if (r0 && !opt.preview && !localStorage.getItem('cd-asktip')) { localStorage.setItem('cd-asktip', '1'); const tip = document.createElement('span'); tip.className = 'sx__tip'; tip.setAttribute('role', 'status'); tip.textContent = '궁금한 건 바로 물어보세요'; r0.append(tip); const ab = $('.askb', r0); if (ab) tip.style.setProperty('--tipx', `${r0.offsetWidth - ab.offsetLeft - ab.offsetWidth / 2 - 6}px`); const bye = () => { tip.classList.add('is-out'); setTimeout(() => tip.remove(), 300); document.removeEventListener('pointerdown', bye, true); }; setTimeout(bye, 4000); document.addEventListener('pointerdown', bye, true); } } catch {}
  secs.forEach((s, k) => { s.inert = k !== cur; s.setAttribute('aria-hidden', k !== cur); });
  if (!opt.preview) dwellStart(v.id, () => DW_KEYS.indexOf(keys[cur]));
  const portrait = $('.why2__portrait', root);
  if (portrait && portrait.dataset.src !== dealerMascot) portrait.addEventListener('error', () => { portrait.src = dealerMascot; }, { once: true });
  place(false); load(cur);
  // 옵션 이미지는 작고(공용 WebP 400px) 자주 보는 화면이라 첫 화면이 뜬 뒤 미리 받아 둔다(서비스 워커가 캐시)
  const pre = () => { const k = keys.indexOf('opts'); if (k > 0 && secs[k]) $$('img[data-src]', secs[k]).forEach(im => { im.src = im.dataset.src; im.removeAttribute('data-src'); }); };
  (window.requestIdleCallback || (f => setTimeout(f, 600)))(pre, { timeout: 2000 });
  vp.addEventListener('scroll', () => { vp.scrollTop = 0; });

  // 입력: 휠·스와이프·키보드. 한 번에 한 화면, 이동 중 추가 입력은 무시
  const busy = () => Date.now() - lock < 650 || document.querySelector('dialog[open]');
  // 내용이 화면보다 긴 경우(작은 화면) 그 안에서 스크롤하고, 끝에 닿은 뒤 한 번 더 밀면 다음 화면으로 넘어간다
  const scrollableWhy = target => {
    const body = target.closest?.('.why2, .sx--price .sx__b, .sx--hist .sx__b, .sx__b.dx');
    return body && body.scrollHeight > body.clientHeight + 1 ? body : null;
  };
  vp.addEventListener('wheel', e => {
    const scroll = scrollableWhy(e.target);
    if (scroll && (e.deltaY < 0 ? scroll.scrollTop > 0 : scroll.scrollTop + scroll.clientHeight < scroll.scrollHeight - 1)) return;
    e.preventDefault(); if (busy() || Math.abs(e.deltaY) < 12) return; go(cur + Math.sign(e.deltaY)); }, { passive: false });
  let t0 = null;
  vp.addEventListener('touchstart', e => { const p = e.touches[0]; const sc = scrollableWhy(e.target); t0 = e.touches.length === 1 ? { x: p.clientX, y: p.clientY, h: !!e.target.closest('.gal__track'), sc, top: sc ? sc.scrollTop <= 0 : true, end: sc ? sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 1 : true } : null; }, { passive: true });
  vp.addEventListener('touchmove', e => { if (t0 && !t0.sc && !(t0.h && Math.abs(e.touches[0].clientX - t0.x) > Math.abs(e.touches[0].clientY - t0.y))) e.preventDefault(); }, { passive: false });
  vp.addEventListener('touchend', e => {
    if (!t0) return; const p = e.changedTouches[0], dx = p.clientX - t0.x, dy = p.clientY - t0.y, edge = dy < 0 ? t0.end : t0.top; t0 = null; if (!edge) return;
    if (Math.abs(dy) > 48 && Math.abs(dy) > Math.abs(dx) * 1.2 && !busy()) go(cur + (dy < 0 ? 1 : -1));
  });
  if (!root._keys) { root._keys = true; addEventListener('keydown', e => {
    if (!root._go || document.querySelector('dialog[open]') || e.target.closest?.('input,textarea,select,.gal__track')) return;
    if (scrollableWhy(e.target) && ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(e.key)) return;
    const d = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key]; const n = +root.dataset.sec || 0;
    if (d) { e.preventDefault(); if (!busy()) root._go(n + d); } else if (e.key === 'Home') root._go(0); else if (e.key === 'End') root._go(99);
  }); }

  // 한 화면에 들어가도록: 목록은 뒤에서부터 숨기고 '+N'으로 나머지를 연다
  const fit = () => secs.forEach(s => {
    const b = $('.sx__b', s); if (!b) return; s.classList.remove('is-tight');
    if (s.dataset.k === 'why') {
      const lead = $('.why2__lead', s), full = $('.why2__full', s);
      if (full) {
        full.hidden = lead.scrollHeight <= lead.clientHeight + 1;
        if (full.hidden) lead.removeAttribute('aria-hidden');
        else lead.setAttribute('aria-hidden', 'true');
      }
      b.tabIndex = b.scrollHeight > b.clientHeight + 1 ? 0 : -1;
      return;
    }
    if (s.dataset.k === 'opts') return fitOpts(s, b);
    const bt = $('.sp__bt', s); if (bt) { bt.hidden = false; bt.hidden = bt.clientHeight < 112; }
    // 과거이력 타임라인: 좁으면 가운데 기록(점검 날짜)부터 접고, 그래도 넘치면 통째로 숨긴다(운행 기간은 위에 있음)
    const tl = $$('.hs__tl li', s), tlBox = $('.hs__tl', s); if (tlBox) tlBox.hidden = false; tl.forEach(x => { x.hidden = false; });
    for (let i = tl.length - 2; i > 0 && b.scrollHeight > b.clientHeight + 1; i--) tl[i].hidden = true;
    if (tlBox && b.scrollHeight > b.clientHeight + 1) tlBox.hidden = true;
    const lists = $$('[data-fit]', s), more = $('[data-more]', s); lists.forEach(l => [...l.children].forEach(x => { x.hidden = false; })); if (more) more.hidden = false;
    const over = () => b.scrollHeight > b.clientHeight + 1;
    if (over()) s.classList.add('is-tight');
    for (let g = 0; g < 60 && over(); g++) { const per = x => x.classList.contains('og') ? 3 : x.classList.contains('vd__l') ? 2 : 1, l = lists.find(x => [...x.children].filter(y => !y.hidden).length > per(x)); if (!l) break; const vis = [...l.children].filter(y => !y.hidden); for (let k = (vis.length % per(l)) || per(l); k > 0 && vis.length > per(l); k--) vis.pop().hidden = true; }
    // 옵션은 3열이 꽉 차게 맞춘다
    lists.filter(l => l.classList.contains('og')).forEach(l => { const vis = [...l.children].filter(y => !y.hidden); if (vis.length < l.children.length) { let k = vis.length % 3; while (k-- > 0) vis.pop().hidden = true; } });
    const hid = lists.reduce((a, l) => a + [...l.children].filter(y => y.hidden).length, 0);
    if (more) { more.hidden = !hid; $('span', more).textContent = hid ? `+${hid}` : ''; }
  });
  // 주요 옵션: 일반 옵션을 줄(3개) 단위로 줄여 한 화면에 맞춘다. 글자·이미지를 줄이지 않고 개수를 줄인다. 다 숨으면 EQUIPMENT 제목도 숨긴다
  const fitOpts = (s, b) => {
    const eq = $('.op__eq', s), items = eq ? [...eq.children] : [], more = $('.op__all', s), sec = eq?.closest('.op__s');
    items.forEach(x => { x.hidden = false; }); if (sec) sec.hidden = false; more.hidden = false;
    const over = () => b.scrollHeight > b.clientHeight + 1;
    let vis = items.length;
    while (over() && vis > 0) { const k = (vis % 3) || 3; for (let j = 0; j < k; j++) items[--vis].hidden = true; }
    if (sec && !vis) sec.hidden = true;
    s.classList.toggle('is-tight', over());
    const hid = (items.length - vis) + (+more.dataset.extra || 0);
    more.hidden = !hid; $('em', more).textContent = hid ? `+${hid}` : '';
  };
  fitTags(root); fit(); requestAnimationFrame(fit); document.fonts?.ready.then(() => { fitTags(root); fit(); });
  $$('img', root).forEach(im => im.complete || im.addEventListener('load', () => fit(), { once: true }));
  let rz; new ResizeObserver(() => { clearTimeout(rz); place(false); rz = setTimeout(() => { fitTags(root); fit(); }, 80); }).observe(vp);

  /* 사진 */
  bindGallery(root, media, v);
  /* 누름 처리 */
  const SH = { opts: () => { const all = [...ctx.hl.top, ...ctx.hl.rest], mixed = all.some(o => o.ref) && all.some(o => o.own);
      return listSheet(`전체 옵션 ${all.length}`, all.map(o => html`<li>${optFig(o, true, mixed)}<b>${o.name}</b></li>`), 'op__eq op__eq--all', all.some(o => o.ref) ? (mixed ? '‘이 차량’ 표시가 없는 이미지는 같은 사양의 참고 이미지입니다.' : '옵션 이미지는 같은 사양의 참고 이미지이며 이 차량을 찍은 사진이 아닙니다.') : ''); },
    video: () => listSheet('전체 영상', ctx.videos.map((x, i) => html`<li><button type="button" data-vid="${i}"><span>${thumb(x) ? html`<img src="${thumb(x)}" alt="" loading="lazy">` : ''}<i>${I.play}</i></span><b>${x.title || '차량 소개 영상'}</b></button></li>`), 'vd__l vd__l--all'),
    check: () => checkSheet(ctx), hist: () => histSheet(ctx), ins: () => insSheet(ctx), docs: () => listSheet('공식 증빙자료', docRows(ctx).map(docItem), 'dc__l', '이전 소유자 이름·주소 등 개인정보는 가린 뒤 공개합니다.'),
    spec: () => specSheet(ctx, dealer), cost: tab => costPage(ctx, c, form, opt, calc, S, cost, tab), value: () => valueSheet(v, ctx.eval, data.value, opt), vcmp: () => cmpSheet(ctx, opt) };
  ctx.openCost = SH.cost;
  onSheet = e => { const vd = e.target.closest('[data-vid]'), dc = e.target.closest('[data-doc]'); if (vd) playVideo(ctx.videos[+vd.dataset.vid], v, opt); if (dc) openDoc(docs.find(d => d.id === dc.dataset.doc), v, opt); };
  root.onclick = e => {
    const t = e.target;
    if (t.closest('[data-next]')) return go(cur + 1);
    if (t.closest('[data-top]')) return go(0);
    if (t.closest('[data-askgo]')) { if (!opt.preview) track('ask', { page: 'ask:header', v: v.id }); return askSheet(ctx, c, form, opt, null, calc, go); }
    const g = t.closest('[data-go]'); if (g) return go(keys.indexOf(g.dataset.go));
    const dx = t.closest('[data-dx]'); if (dx) { if (!opt.preview) trackOnce('report', `${v.id}:dx:${dx.dataset.dx}`, { page: `car:check:${dx.dataset.dx}`, v: v.id }); return areaSheet(ctx, dx.dataset.dx, opt); }
    const sh = t.closest('[data-sh]'); if (sh) { const k = sh.dataset.sh; if (!opt.preview) trackOnce('report', `${v.id}:${k}`, { page: `car:${k}`, v: v.id }); return SH[k]?.(sh.dataset.tab); }
    const vd = t.closest('[data-vid]'); if (vd) return playVideo(ctx.videos[+vd.dataset.vid], v, opt);
    const dc = t.closest('[data-doc]'); if (dc) return openDoc(docs.find(d => d.id === dc.dataset.doc), v, opt);
    const fin = t.closest('[data-fin]'); if (fin) return finSheet(fin.dataset.fin, c, ctx, opt, calc, S, form);
    const ask = t.closest('[data-ask]'); if (ask) { if (ask.dataset.ask === 'cost' && !opt.preview) track('cta', { page: 'purchase_consultation_click', v: v.id }); return consultSheet(ctx, c, form, opt, ask.dataset.ask === 'cost' ? calc() : null, S); }
    if (t.closest('[data-visit]')) return visitSheet(ctx, c, form, opt);
    const bb = t.closest('[data-buy]'); if (bb) { if (e.detail) { if (performance.now() - (bb._t || 0) > 600) nudge(bb); return; } return buySheet(ctx, c, form, opt, calc, S); }
    if (t.closest('[data-cmp]')) return opt.onCompare?.(t.closest('[data-cmp]'));
    const q = t.closest('[data-q]'); if (q) return askSheet(ctx, c, form, opt, { k: q.dataset.q }, calc, go);
  };
  opt.onCompare?.($('[data-cmp]', root), true);
  ctx.buy = step => buySheet(ctx, c, form, opt, calc, S, step);
  // 새 탭(또는 카카오톡 밖 브라우저)에서 돌아왔을 때: 화면은 그대로이고, 돌아온 것만 센다(조회 완료 여부는 추정하지 않는다)
  root._vid = v.id;
  if (!opt.preview && !root._psBack) { root._psBack = true; const back = () => { if (document.visibilityState !== 'visible' || !root._vid || !readPlan(root._vid)?.out) return; donePlan(); track('cta', { page: 'purchase_plan_resume', v: root._vid }); }; document.addEventListener('visibilitychange', back); addEventListener('pageshow', back); }
  if (resumed) setTimeout(() => finSheet(resumed.tab, c, ctx, opt, calc, S, form, true), 250);
  // 업무앱 '고객 화면 미리보기'에서 바로 구매 준비 창을 연다(예시 모드에서만)
  const psq = demo && !opt.preview && !root._psq && new URLSearchParams(location.search).get('ps');
  if (psq === 'loan' || psq === 'ins') { root._psq = true; setTimeout(() => finSheet(psq, c, ctx, opt, calc, S, form), 400); }
  // 계약금 결제창에서 돌아온 경우 결과 화면
  if (!opt.preview) { const r = takeReturn(); if (r) payResult(ctx, c, r, opt, root); }
}

/* ---------- 사진 ---------- */
/* 가격 아래 배지: 버튼은 글자 길이 그대로, 줄바꿈 대신 글자를 줄여 한 줄에 맞춘다.
   가장 작은 글자로도 안 되면 그때만 줄을 나누되, 줄마다 남는 자리가 적게 순서를 바꾼다 */
function fitTags(root) {
  const w = $('.f1__tags', root); if (!w || !w.offsetParent) return;
  const tags = [...w.children], over = () => w.scrollWidth > w.clientWidth + 1;
  w.classList.remove('is-wrap'); w.style.removeProperty('--tg'); tags.forEach(t => t.style.removeProperty('order'));
  for (let f = 11; f >= 9.5 && over(); f -= .5) w.style.setProperty('--tg', `${f}px`);
  if (!over()) return;
  const gap = parseFloat(getComputedStyle(w).columnGap) || 0, max = w.clientWidth, rows = [{ w: tags[0].offsetWidth, t: [tags[0]] }];
  // 첫 배지(사고 여부)는 맨 앞에 두고, 나머지는 긴 것부터 빈자리에 채운다
  tags.slice(1).map(t => [t, t.offsetWidth]).sort((a, b) => b[1] - a[1]).forEach(([t, wd]) => {
    const r = rows.find(r => r.w + gap + wd <= max); if (r) { r.w += gap + wd; r.t.push(t); } else rows.push({ w: wd, t: [t] });
  });
  let o = 0; rows.forEach(r => r.t.forEach(t => { t.style.order = o++; }));
  w.classList.add('is-wrap');
}

// 사진이 박스보다 높아 위아래가 잘릴 때, AI가 정한 지킬 영역(ft~fb)이 가운데 오도록 잘라낼 위치를 정한다
function frameFit(root) {
  const box = $('.f1__g .gal__view', root); if (!box?.clientWidth) return;
  const k = box.clientHeight / box.clientWidth;
  for (const im of root.querySelectorAll('.f1__g img[data-ft]')) {
    const c = 1 - k / +im.dataset.r; if (c <= 0) { im.style.objectPosition = ''; continue; }
    const o = Math.min(c, Math.max(0, (+im.dataset.ft + +im.dataset.fb) / 200 - (1 - c) / 2));
    im.style.objectPosition = `50% ${Math.round(o / c * 100)}%`;
  }
}
function bindGallery(root, media, v) {
  const tr = $('.gal__track', root); if (!tr) return;
  frameFit(root); addEventListener('resize', () => frameFit(root), { passive: true });
  const count = $('.gal__count b', root), groups = photoGroups(media), idx = () => Math.max(0, Math.min(media.length - 1, Math.round(tr.scrollLeft / tr.clientWidth)));
  let cur = 0;
  tr.addEventListener('scroll', () => { const i = idx(); if (i === cur) return; cur = i; count.textContent = i + 1; const n = tr.children[i + 1]?.querySelector('img'); if (n) n.loading = 'eager'; }, { passive: true });
  tr.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); tr.scrollTo({ left: (idx() + d) * tr.clientWidth, behavior: calm() ? 'instant' : 'smooth' }); } });
  tr.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; trackOnce('gallery', `${v.id}:car`, { page: 'car', v: v.id });
    openViewer(media.map(m => ({ src: m.l, low: m.m, group: photoGroup(m.category), label: photoLabel(m) })), +b.dataset.i, i => tr.scrollTo({ left: i * tr.clientWidth, behavior: 'instant' }), groups); });
  if (media.length < 2) $('.gal__count', root).hidden = true;
}

/* ---------- 아래 창: 휴대폰 뒤로 가기로 닫힌다(back.js 공통) ---------- */
function open(title, paint, onClick) {
  const s = sheet(title, paint, onClick); s.d.classList.add('wsh--cd');
  return s;
}
let onSheet = null;
const listSheet = (title, items, cls, note = '') => open(title, b => set(b, html`${note ? html`<p class="wsh__hint">${note}</p>` : ''}<ul class="${cls}">${items}</ul>`), e => onSheet?.(e));
function checkSheet({ rep: R, v }) {
  const it = R.items || {}, names = { battery: '배터리', charging: '충전', exterior: '외관', interior: '실내', driving: '주행', electronics: '전자장치', tire: '소모품(타이어·휠·브레이크)', software: '소프트웨어', history: '사고 및 보험 이력', frame: '주요 골격', flood: '침수 및 전손', maintenance: '주요 정비', warranty: '보증' };
  open('전체 점검 결과', b => set(b, html`<p class="wsh__hint">${[R.checker, R.checkedAt && `${R.checkedAt} 점검`].filter(Boolean).join(' · ')}</p><ul class="ck2__g ck2__g--all">${Object.keys(names).filter(k => it[k]).map(k => { const [t, tone, ic] = stOf(it[k].s); return html`<li class="is-${tone}"><span>${ic}</span><b>${names[k]}</b><em>${t}</em>${it[k].note ? html`<small>${it[k].note}</small>` : ''}</li>`; })}</ul>
    <div class="shx">${R.summary ? html`<h3>종합 의견</h3>${para(R.summary)}` : ''}${R.pros ? html`<h3>좋은 점</h3>${para(R.pros)}` : ''}${R.cons ? html`<h3>아쉬운 점</h3>${para(R.cons)}` : ''}${(R.flaws || []).map(f => html`<h3>${f.title}</h3>${para(f.note)}`)}${R.battery?.method || R.battery?.cond ? html`<h3>배터리 측정</h3><p>${[R.battery.method, R.battery.cond, R.battery.note].filter(Boolean).join(' · ')}</p>` : ''}</div>
    <a class="sx__more" href="../report/?id=${v.id}">PARTNERS REPORT 자세히</a><p class="sx__fine">법정 성능·상태점검기록부와 별개인 PARTNERS 자체 점검입니다. 미확인은 양호로 보지 않습니다.</p>`));
}
/* 점검 영역 하나의 세부 결과: 등록된 값만 보여 준다. 없는 값은 만들지 않는다 */
function areaSheet(ctx, k, opt) {
  const { rep: R, v, docs, media } = ctx, x = (R.items || {})[k] || {}, tone = stOf(x.s)[1], ev = v.ev || {}, B = R.battery || {};
  const nums = k === 'battery' ? [['배터리 건강도(SOH)', ev.soh != null && ev.soh !== '' && `${ev.soh}%`], ['완충 주행거리', ev.range > 0 && `약 ${num(ev.range)}km`], ['측정일', ev.soh != null && ev.sohDate], ['측정 방법', B.method || (ev.soh != null && ev.sohMethod)], ['측정 조건', B.cond], ['비고', B.note]].filter(r => r[1]) : [];
  const marks = (R.marks || []).filter(m => k === 'tire' ? m.kind === 'wheel' : k === 'exterior' && m.kind !== 'wheel');
  const ds = k === 'battery' ? docs.filter(d => /배터리/.test(`${d.kind} ${d.title}`)) : [];
  const has = m => m.mid && media.some(p => p.id === m.mid);
  open(CHECK8.find(c => c[0] === k)?.[1] || '점검 결과', b => set(b, html`<p class="dxs__st is-${tone}"><i></i>${TONE_T[tone]}</p><div class="shx">
    ${x.note ? html`<h3>대표 소견</h3>${para(x.note)}` : ''}
    ${nums.length ? html`<h3>측정 수치</h3><dl class="rows">${nums.map(([a, c]) => row(a, c))}</dl>` : ''}
    ${marks.length ? html`<h3>확인한 위치</h3><ul class="dxs__m">${marks.map(m => html`<li><span><b>${[VIEWS[m.view], MARKS[m.kind]].filter(Boolean).join(' ')}</b>${m.note ? html`<small>${m.note}</small>` : ''}</span>${has(m) ? html`<button type="button" data-pic="${m.mid}">사진 보기</button>` : ''}</li>`)}</ul>` : ''}
    ${ds.length ? html`<h3>증빙자료</h3><ul class="dc__l">${ds.map(d => docItem({ t: d.title || d.kind, list: [d] }))}</ul>` : ''}
    ${!x.note && !nums.length && !marks.length && !ds.length ? html`<p class="wsh__hint">${tone === 'unk' ? '아직 확인하지 않은 항목입니다. 양호로 보지 않습니다.' : '등록된 세부 내용이 없습니다.'}</p>` : ''}</div>
    <p class="sx__fine">법정 성능·상태점검과 별개인 PARTNERS 자체 점검입니다.</p>`), e => {
    const dc = e.target.closest('[data-doc]'), pc = e.target.closest('[data-pic]');
    if (dc) openDoc(docs.find(d => d.id === dc.dataset.doc), v, opt);
    if (pc) { const i = media.findIndex(p => p.id === pc.dataset.pic); if (i >= 0) openViewer(media.map(p => ({ src: p.l, low: p.m, group: photoGroup(p.category), label: photoLabel(p) })), i); }
  });
}
function histSheet({ v }) {
  const c = v.condition, l = v.legal || {};
  open('전체 과거이력', b => set(b, html`<dl class="rows">${Object.entries(HISTORY).map(([k, n]) => row(n, html`${unk(c[k].v) ? '미확인' : c[k].v === 'none' ? '없음 확인' : '있음'}${c[k].note ? html`<small>${c[k].note}</small>` : ''}`))}${row('보험처리 건수', ok(l.insCount) && `${l.insCount}건`)}${row('보험처리 금액', ok(l.insAmount) && `${num(l.insAmount)}만원`)}${row('소유자 수', Number.isInteger(l.owners) && `${l.owners}명`)}${row('최초 등록일', v.firstReg)}${row('등록 지역', l.region)}${row('조회 출처', l.histSrc)}${row('조회 기준일', l.histAt)}</dl><p class="sx__fine">‘무사고’는 사고 이력이 없음을, ‘보험처리 없음’은 보험 처리 기록이 없음을 뜻합니다. 미확인은 이력이 없다는 뜻이 아닙니다.</p>`));
}
function insSheet({ v }) {
  const c = v.condition, l = v.legal || {};
  open('전체 보험이력', b => set(b, html`<dl class="rows">${row('보험 이력', unk(c.insurance.v) ? '미확인' : c.insurance.v === 'none' ? '없음 확인' : '있음')}${row('처리 건수', ok(l.insCount) && `${l.insCount}건`)}${row('처리 금액', ok(l.insAmount) && `${num(l.insAmount)}만원`)}${row('내용', c.insurance.note)}${row('조회 출처', l.histSrc)}${row('조회 기준일', l.histAt)}</dl><p class="sx__fine">보험이력 조회 자료가 등록되면 이곳에서 원문을 볼 수 있어요.</p>`));
}
function specSheet({ v }, dealer) {
  open('전체 제원·법정 고지', b => set(b, html`<dl class="rows">${specRows(v, true).map(([k, x]) => row(k, x))}${sellerRows(dealer)}</dl>`));
}
/* 구매비용: 전체 화면. 위에 총액, 알약 메뉴로 '구매 비용'(내역·별도 비용)과 '할부'(선수금·기간·월 납입)를 나눠 본다 */
function costPage(ctx, c, form, opt, calc, S, D, tab) {
  const { v } = ctx; if (!calc()) return;
  S.tab = tab || S.tab || 'cost'; S.pay = S.tab === 'loan' ? 'loan' : 'cash';
  const paint = b => {
    const x = calc(), dn = Math.round(v.price * S.down / 100), T = S.tab;
    set(b, html`<div class="cp">
      ${T === 'loan' ? loanHero(v, x, S) : html`<section class="cp__tot"><p>총 예상 구매비용</p><b>${num(x.total)}<small>만원</small></b><span>${x.full ? '차량가 + 취득세·등록비 등 예상' : '차량가 기준 · 취득세·등록비는 상담 때 안내'}</span></section>`}
      <div class="cp__pills" role="tablist" aria-label="구매비용 보기">${[['cost', '구매 비용'], ['loan', '할부']].map(([k, l]) => html`<button type="button" role="tab" data-tab="${k}" aria-selected="${T === k}">${l}</button>`)}</div>
      <div role="tabpanel" aria-label="${T === 'loan' ? '할부' : '구매 비용'}" class="cp__panel">${T === 'loan'
        ? html`${loanChips(S)}
        <dl class="rows"><div><dt>할부 원금</dt><dd>${num(x.principal)}만원</dd></div><div><dt>총 이자(예상)</dt><dd>${num(x.interest)}만원</dd></div><div><dt>총 낼 금액(예상)</dt><dd>${num(dn + x.principal + x.interest)}만원</dd></div></dl>
        <button type="button" class="cp__lnk" data-fin="loan">내 대출한도 알아보기 ${I.next}</button>
        <p class="sx__fine">원리금균등 기준. 금리는 금융사 심사로 정해지며, 위 금액은 확정 비용이 아닌 예상치입니다.</p>`
        : html`<dl class="rows"><div><dt>차량 가격</dt><dd>${num(v.price)}만원</dd></div>${x.items.map(([n, a]) => html`<div><dt>${n}</dt><dd>${num(a)}만원</dd></div>`)}<div class="is-sum"><dt>합계(예상)</dt><dd><b>${num(x.total)}만원</b></dd></div></dl>
        <h3>별도 비용</h3><ul class="cp__etc"><li><b>탁송비</b><span>받으실 지역에 따라 상담 때 알려 드려요</span></li><li><b>자동차 보험료</b><span>나이·운전 경력에 따라 달라요</span><button type="button" data-fin="ins">보험료 조회</button></li></ul>
        <p class="sx__fine">${x.full ? `${D?.taxNote || '취득세는 지역·감면에 따라 달라질 수 있어요.'} ` : ''}위 금액은 확정 비용이 아닌 예상치입니다.</p>`}
        <a class="sx__more" href="../cost/?id=${v.id}">직접 자세히 계산하기</a></div>
      <div class="cp__foot"><p class="cp__sum" aria-live="polite"><small>${T === 'loan' ? `할부 ${S.months}개월 · 월 예상` : '일시불 · 총 예상'}</small><b>${num(T === 'loan' ? x.pay : x.total)}<i>만원</i></b></p><button type="button" class="cp__ask" data-ask="cost">이 조건으로 상담</button></div></div>`);
    paintBar(b);
  };
  const s = open('구매비용', paint, (e, { redraw, close }) => {
    const t = e.target, p = t.closest('[data-tab]'), d = t.closest('[data-dn]'), m = t.closest('[data-mo]');
    if (p) { S.tab = p.dataset.tab; S.pay = S.tab === 'loan' ? 'loan' : 'cash'; redraw(); $('.wsh__body', s.d).scrollTop = 0; return; }
    if (d || m) {
      if (d) S.down = +d.dataset.dn; else S.months = +m.dataset.mo;
      redraw(); if (!opt.preview) trackOnce('calc', `${v.id}:car`, { page: 'car', v: v.id }); return;
    }
    const f = t.closest('[data-fin]'), a = t.closest('[data-ask]'); if (!f && !a) return;
    if (a && !opt.preview) track('cta', { page: 'purchase_consultation_click', v: v.id });
    close(); setTimeout(() => f ? finSheet(f.dataset.fin, c, ctx, opt, calc, S, form) : consultSheet(ctx, c, form, opt, calc(), S), 220);
  });
  s.d.classList.add('wsh--full'); const x = $('[data-x]', s.d); x.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>'; x.setAttribute('aria-label', '뒤로');
}
/* 구매 준비(PURCHASE SUPPORT): 금융사·보험사의 공식 조회 페이지로 보낸다. 제휴·중개·추천이 아니며 조회 결과를 받지 않는다 */
// 예시 모드·개발 미리보기 전용 공식 로고(내부 확인용, 사용 허락 전이라 실제 고객 화면에는 쓰지 않는다)
const PV_LOGO = { kakaobank: 'kakaobank.png', shinhan: 'shinhancard.svg', kbcap: 'kbcapital.png', samsung: 'samsungfire.svg', hyundai: 'hyundaimarine.png' };
const psLogo = (s, pv) => { const u = pv && PV_LOGO[s.id] ? `../assets/fin/${PV_LOGO[s.id]}` : okLogo(s.logo); return html`<i class="ps__lg ${pv && s.id === 'kakaobank' ? 'is-app' : ''}" aria-hidden="true">${u ? html`<img src="${u}" alt="">` : s.name.replace(/\s/g, '').slice(0, 2)}</i>`; };
function finSheet(kind, c, ctx, opt, calc, S, form, back = false) {
  const { v } = ctx, st = { tab: kind === 'ins' ? 'ins' : 'loan', go: null, doc: undefined };
  const T = page => { if (!opt.preview) track('cta', { page: page.slice(0, 40), v: v.id }); };
  const seen = new Set(), opened = k => { if (back || seen.has(k)) return; seen.add(k); T(k === 'ins' ? 'insurance_service_open' : 'loan_service_open'); };
  opened(st.tab);
  const x0 = () => calc?.() || null;
  if (st.tab === 'loan') S.pay = 'loan';
  const planText = x => x ? (x.cash ? `일시불 · 총 예상 ${num(x.total)}만원` : `${S.down}% · ${S.months}개월 · 월 ${num(x.pay)}만원`) : '';
  // 예시 모드·개발 미리보기: 켜진 서비스가 없으면 등록된 서비스로 '연결된 모습'을 보여 준다(이동은 막음)
  const mockOk = !!opt.preview || demo;
  const isPv = () => mockOk && st.doc !== undefined && !liveSvcs(st.doc, st.tab).length;
  const svcs = () => st.doc === undefined ? null : isPv() ? previewSvcs(st.doc, st.tab) : liveSvcs(st.doc, st.tab);
  const loanText = () => { const x = x0(); return [`테슬라 ${fullName(v)}`, v.year && `${v.year}년식`, `차량가 ${num(v.price)}만원`, x && !x.cash && `희망 대출금 ${num(x.principal)}만원`, x && !x.cash && `${S.months}개월`].filter(Boolean).join(' · '); };
  const carText = () => [`테슬라 ${fullName(v)}`, v.year && `${v.year}년식`, v.firstReg && `최초 등록 ${v.firstReg}`, v.price && `구입 가격 ${num(v.price)}만원`].filter(Boolean).join(' · ');
  const paint = b => {
    const x = x0(), list = svcs(), g = st.go, L = st.tab === 'loan', pv = isPv();
    const foot = x ? html`<div class="ps__foot"><p class="ps__plan"><small>${x.cash ? '내 구매 조건' : '선수금 · 기간 · 월 예상'}</small><span>${planText(x)}</span></p><button type="button" class="ps__ask" data-ask="plan">이 조건으로 상담</button></div>` : '';
    const note = html`<p class="ps__note">${NOTICE[0]}<br>${NOTICE[1]}</p>`;
    if (g) {
      const url = okUrl(g.url) || '#', k = inKakao() && url !== '#';
      return set(b, html`<div class="ps ps--go"><div class="ps__gh">${psLogo(g, mockOk)}<p><b>${g.name}</b><small>${g.svc}</small></p></div>
        <p class="ps__gt">${g.name} 공식 페이지로 이동해요</p>
        <p class="ps__gs">${k ? '카카오톡 밖 브라우저에서 열려요.' : '새 창에서 열려요.'} 돌아오면 보던 조건 그대로예요.</p>
        <button type="button" class="ps__cp" data-copy>${I.copy}<span>${L ? '대출 조건 복사' : '차량 정보 복사'}<small>${L ? loanText() : carText()}</small></span></button>
        ${pv ? html`<p class="ps__pv">연결 전 미리보기예요. 대표 확인 후 실제 페이지로 연결돼요.</p>` : ''}
        <a class="ps__btn" href="${k ? kakaoOut(url) : url}" ${k ? '' : raw('target="_blank"')} rel="noopener noreferrer" data-out="${g.id}">이동하기${I.ext}</a>
        <button type="button" class="ps__back" data-psback>다른 서비스 보기</button>${note}</div>`);
    }
    // 대출한도: 이 차 가격으로 필요한 대출금·월 납입을 먼저 보여 준다. 보험료: 보험사 계산에 넣을 이 차 정보
    const top = L ? (x && !x.cash ? html`<dl class="ps__nd"><div><dt>필요한 대출금</dt><dd>${num(x.principal)}<small>만원</small></dd></div><div><dt>월 납입 예상</dt><dd>${num(x.pay)}<small>만원</small></dd><em>하루 약 ${num(perDay(x.pay))}원</em></div></dl>${loanChips(S)}<p class="ps__fx">연 ${x.rate}% 예시 금리 · 원리금균등. 실제 한도·금리는 금융사 심사로 정해져요.</p>` : '')
      : html`<div class="ps__ih"><p>보험사 계산에 넣을 이 차 정보</p><button type="button" data-copy>${I.copy}복사</button></div>
        <dl class="ps__car"><div><dt>차량</dt><dd>테슬라 ${fullName(v)}</dd></div>${v.year ? html`<div><dt>연식</dt><dd>${v.year}년식${v.firstReg ? html`<small>최초 등록 ${v.firstReg}</small>` : ''}</dd></div>` : ''}${v.price ? html`<div><dt>구입 가격</dt><dd>${num(v.price)}만원</dd></div>` : ''}</dl>
        <p class="ps__fx">보험료는 나이·운전 경력·보장 범위에 따라 달라요. 공식 계산으로 내 조건 그대로 확인하세요.</p>`;
    set(b, html`<div class="ps"><p class="ps__eb">PURCHASE SUPPORT</p>
      <div class="ps__tabs" role="tablist" aria-label="조회 종류">${KINDS.map(([k, l]) => html`<button type="button" role="tab" data-pt="${k}" aria-selected="${st.tab === k}">${l}</button>`)}</div>
      <div role="tabpanel" class="ps__panel">${top}${list == null ? html`<p class="ps__gs" role="status">불러오는 중</p>`
        : list.length ? html`<p class="ps__lt">${L ? '공식 한도 조회' : '공식 보험료 계산'}${pv ? html`<span class="ps__pvb">연결 전 미리보기</span>` : ''}</p><ul class="ps__l">${list.map(s => html`<li><button type="button" data-svc="${s.id}">${psLogo(s, mockOk)}<span><b>${s.name}</b>${s.svc ? html`<small>${s.svc}</small>` : ''}${s.desc ? html`<em>${s.desc}</em>` : ''}</span>${I.ext}</button></li>`)}</ul>`
        : html`<p class="ps__gs">${L ? '공식 한도 조회 연결은 준비 중이에요. 이 조건으로 상담하면 대출 진행을 도와드려요.' : '공식 보험료 계산 연결은 준비 중이에요. 상담 때 함께 알려 드려요.'}</p>`}</div>
      ${note}${foot}</div>`);
  };
  const s = open('구매 준비', paint, (e, { redraw, close }) => {
    const t = e.target, tb = t.closest('[data-pt]');
    if (tb) { st.tab = tb.dataset.pt; if (st.tab === 'loan') S.pay = 'loan'; opened(st.tab); return redraw(); }
    const d = t.closest('[data-dn]'), m = t.closest('[data-mo]');
    if (d || m) { if (d) S.down = +d.dataset.dn; else S.months = +m.dataset.mo; S.pay = 'loan'; if (!opt.preview) trackOnce('calc', `${v.id}:car`, { page: 'car', v: v.id }); return redraw(); }
    if (t.closest('[data-copy]')) { const txt = st.tab === 'loan' ? loanText() : carText(); (navigator.clipboard?.writeText(txt) || Promise.reject()).then(() => toast(st.tab === 'loan' ? '대출 조건을 복사했어요' : '차량 정보를 복사했어요'), () => toast(txt)); return; }
    const sv = t.closest('[data-svc]'); if (sv) { st.go = (svcs() || []).find(x => x.id === sv.dataset.svc) || null; return redraw(); }
    if (t.closest('[data-psback]')) { st.go = null; return redraw(); }
    const out = t.closest('[data-out]');
    if (out) {
      const g = st.go, url = g && okUrl(g.url); if (!url && !isPv()) { e.preventDefault(); return; }
      if (opt.preview || isPv()) { e.preventDefault(); return toast(isPv() ? '연결 전 미리보기예요. 실제 이동은 연결 후에 돼요' : '미리보기에서는 외부로 이동하지 않아요'); }
      const x = x0(); savePlan({ v: v.id, tab: st.tab, pay: S.pay, down: S.down, months: S.months, rate: x?.rate ?? null, sec: +(document.querySelector('.cd')?.closest('[data-sec]')?.dataset.sec ?? 0) });
      T(`external_service_click:${g.id}`);
      // 카카오톡 밖으로 못 나가면(앱 미설치·차단) 같은 창에서 연다. 돌아오면 조건이 복원된다
      if (inKakao()) setTimeout(() => { if (document.visibilityState === 'visible') location.href = url; }, 1500);
      setTimeout(() => { st.go = null; redraw(); }, 400);
      return;
    }
    if (t.closest('[data-ask="plan"]')) { T('purchase_consultation_click'); close(); setTimeout(() => consultSheet(ctx, c, form, opt, x0(), S), 220); }
  });
  s.d.classList.add('wsh--ps');
  getExtSvc().catch(() => null).then(d => { st.doc = d; if (s.d.isConnected) s.redraw(); });
}
const ways = (c, v, row) => waysRow(c, row);

/* 상담하기: 전화·카카오톡·상담 신청. 이 차량 정보가 함께 간다 */
async function consultSheet(ctx, c, form, opt, calcX, S, ask = '') {
  const { v } = ctx; if (!opt.preview) track('cta', { page: 'car:consult', v: v.id });
  const msg = ask ? `[질문] ${ask}` : calcX ? (calcX.cash ? `현금 구매, 총 예상 ${num(calcX.total)}만원 기준으로 상담 원해요.` : `선수금 ${S.down}%, ${S.months}개월(연 ${calcX.rate}%) 조건으로 상담 원해요.`) : '';
  // 문의 차량은 한 줄로만(신청하면 함께 전달된다). 전화·카카오톡은 한 줄 버튼, 그 아래 한 화면 신청 양식
  const s = open(ctx.wait ? '대기 문의' : '상담하기', b => set(b, html`<p class="cs__car"><b>${fullName(v)}</b>${v.stockNo ? html`<span>${v.stockNo}</span>` : ''}</p>${ways(c, v, 'row')}${form ? html`<div class="lf" id="cdlf"></div>` : ''}`));
  s.d.classList.add('wsh--cta', 'wsh--cs');
  if (form) await leadIn($('#cdlf', s.d), 'buy', ctx, { topic: calcX ? 'loan' : null, message: msg, compact: true });
}
async function visitSheet(ctx, c, form, opt) {
  if (!opt.preview) track('cta', { page: 'car:visit', v: ctx.v.id });
  const contact = ways(c, ctx.v);
  if (!form || (!configured && !ctx.fixture) || ctx.home.formsOpen !== true || (opt.preview && !ctx.fixture)) {
    const s = open('방문예약', b => set(b, html`<p class="wsh__hint">편한 날짜와 시간을 알려 주세요. 대표가 확인 후 확정해 드려요.</p>${contact}`));
    s.d.classList.add('wsh--cta');
    return;
  }
  const s = open('방문예약', b => set(b, html`<p role="status">예약 화면을 불러오는 중입니다.</p>`));
  s.d.classList.add('visit-sheet');
  const { mountVisit } = await import('./visit-open.js');
  mountVisit(s, { ...ctx, contact, summary: askSum(ctx.v.id), consult: () => $('.cta [data-ask="consult"]')?.click() });
}
// 이 기기·이 탭에서 이 차량에 대해 ASK PARTNERS로 물어본 것. 신청할 때 대표가 볼 수 있게 함께 보낸다(관리자만 열람)
const ASKLOG = 'cd-ask';
const askLog = id => { try { return JSON.parse(sessionStorage.getItem(ASKLOG) || '{}')[id] || []; } catch { return []; } };
function logAsk(id, q, c = '') {
  try { const m = JSON.parse(sessionStorage.getItem(ASKLOG) || '{}'), l = (m[id] || []).filter(x => x.q !== q); l.push({ q: q.slice(0, 120), c: c.slice(0, 80) }); m[id] = l.slice(-6); sessionStorage.setItem(ASKLOG, JSON.stringify(m)); } catch {}
}
const askSum = id => { const l = askLog(id); return l.length ? `ASK 질문: ${l.map(x => x.c ? `${x.q} → ${x.c}` : x.q).join(' / ')}` : ''; };
async function leadIn(box, type, ctx, x = {}) {
  const as = askSum(ctx.v.id);
  if (as) { const e = { ...(x.extra || {}) }; e.summary = (e.summary ? `${e.summary} · ${as}` : as).slice(0, 500); x = { ...x, extra: e }; }
  set(box, html`<p class="muted">불러오는 중</p>`);
  // 신청 양식 모양은 상담문의 화면과 같은 스타일을 쓴다(필요할 때만 받는다)
  if (!document.querySelector('link[data-lead-css]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '../css/pages.css'; l.dataset.leadCss = ''; document.head.append(l); await new Promise(r => { l.onload = l.onerror = r; }); }
  const [{ leadForm }, S] = await Promise.all([import('./leadform.js'), import('./suite-api.js')]);
  const booking = type === 'visit' ? await S.getBooking().catch(() => null) : null;
  leadForm(box, type, { home: ctx.home, dealer: ctx.dealer, booking, topic: x.topic ? S.TOPICS.find(t => t[0] === x.topic)?.[1] : null, vehicle: { id: ctx.v.id, name: fullName(ctx.v) }, extra: x.extra, onDone: x.onDone, fixture: ctx.fixture, compact: x.compact });
  if (x.message && box.querySelector('[name=message]')) box.querySelector('[name=message]').value = x.message;
}

/* 바로구매: 비용 확인 → 결제 방식 → 인수 방식 → 연락처. 계약이나 결제가 아니다 */
const BUYKEY = 'cd-buy';
// 바로구매(초안): 차 요약 → 결제 방식 → 인수 방식·희망 시기 → 안심 안내·연락처. 결제는 하지 않고 구매 신청만 받는다
const WHEN = [['week', '이번 주'], ['2w', '2주 안'], ['month', '한 달 안'], ['tbd', '아직 미정']];
const FLOW = ['대표가 전화로 차량 상태·조건 확인', '계약서 작성(계약금은 이때 안내)', '서류 준비·명의 이전', '차량 인수'];
// 계약금 결제에 쓸 이름·연락처(구매 신청 때 받은 것). 이 탭에만 둔다
const PAYWHO = 'cd-paywho';
const payWho = id => { try { return JSON.parse(sessionStorage.getItem(PAYWHO) || '{}')[id] || null; } catch { return null; } };
const carHead = ({ v, media }) => { const pic = media?.[0]?.m, soh = v.ev?.soh; return html`<div class="bf__car">${pic ? html`<img src="${pic}" alt="">` : ''}<p><b>${v.year ? `${v.year} ` : ''}${v.model}</b><small>${[v.km != null && `${num(v.km)}km`, soh != null && `배터리 ${soh}%`].filter(Boolean).join(' · ')}</small></p><strong>${num(v.price)}<i>만원</i></strong></div>`; };
// 환불 조건: 관리자가 적은 문구. 아직 정하지 않았으면 '미정'으로 보인다
const refundBox = pi => html`<div class="bf__refund"><b>환불 조건</b>${pi?.refundText ? para(pi.refundText) : html`<p>실차 확인 후 취소하면 환불해 드려요. <em class="bf__tbd">세부 조건 미정</em></p>`}</div>`;
function buySheet(ctx, c, form, opt, calc, S, start) {
  const { v } = ctx; if (!opt.preview) track('cta', { page: 'car:buy', v: v.id });
  let done; try { done = JSON.parse(localStorage.getItem(BUYKEY) || '{}')[v.id]; } catch {}
  const st = { step: start ?? (done && Date.now() - done < 30 * 864e5 ? 9 : 0), pay: S.pay === 'cash' ? 'cash' : 'loan', get: '', when: '', pi: undefined, who: payWho(v.id) };
  const d = ctx.dealer, tr = trustItems(ctx.home);
  const own = tr.find(x => x.k === 'steps')?.text.split(/\n+/).map(x => x.trim()).filter(Boolean), flow = own?.length ? own : FLOW;
  const head = carHead(ctx);
  const paint = b => {
    const x = calc(), pi = st.pi, n = pi ? 4 : 3;
    if (st.step === 9) return set(b, html`<div class="bf">${head}<p class="bf__t">구매 신청을 받았어요</p><p class="fin__p">대표가 확인하고 전화드려요. 이 차는 관심 차량에 담아 두었어요.</p>${pi && st.who ? html`<button type="button" class="bf__go" data-topay>계약금 ${num(pi.deposit)}만원 결제하기</button>` : ''}${ways(c, v)}<button type="button" class="bf__link" data-again>다시 신청하기</button></div>`);
    const dots = html`<p class="bf__dots" aria-label="${st.step + 1} / ${n}단계">${Array.from({ length: n }, (_, i) => html`<i class="${i <= st.step ? 'on' : ''}"></i>`)}</p>`;
    if (st.step === 3 && pi === undefined) return set(b, html`<div class="bf">${head}<p class="fin__p" role="status">결제 준비 중</p></div>`);
    if (st.step === 3) return set(b, pi ? html`<div class="bf">${head}${dots}<p class="bf__t">계약금 결제</p>
      <p class="bf__safe">${I.ok}<span><b>구매 신청을 받았어요.</b> 계약금을 내면 이 차를 바로 잡아 둘 수 있어요.</span></p>
      <div class="bf__sum"><span>계약금</span><b>${num(pi.deposit)}<i>만원</i></b></div>
      <p class="bf__k">나머지 금액은 계약서를 쓸 때 안내해요.</p>${refundBox(pi)}
      ${pi.test ? html`<p class="bf__test">테스트 결제예요. 실제 돈은 나가지 않아요.</p>` : ''}
      <div class="bf__pm" id="bfpm"></div><div id="bfag"></div><p class="bf__err" role="alert" hidden></p>
      <button type="button" class="bf__go" data-paygo disabled>${num(pi.deposit)}만원 결제하기</button>
      <button type="button" class="bf__link" data-later>나중에 할게요</button></div>` : html`<div class="bf">${head}<p class="bf__t">지금은 온라인 결제를 받지 않아요</p><p class="fin__p">대표가 전화로 계약을 안내해 드려요.</p>${ways(c, v)}</div>`);
    if (st.step === 0) return set(b, html`<div class="bf">${head}${dots}<p class="bf__t">결제 방식</p><div class="bf__opt" role="radiogroup">${Object.entries(PAY).map(([k, l]) => html`<button type="button" role="radio" data-p="${k}" aria-checked="${st.pay === k}"><b>${l}</b><small>${k === 'cash' ? '한 번에 결제' : k === 'loan' ? '선수금 + 매달 나눠 내기' : '일부 현금 + 할부'}</small></button>`)}</div>
      <div class="bf__sum"><span>${st.pay === 'cash' ? '총 예상 구매비용' : `월 예상 납입(${S.down}% 선수, ${S.months}개월)`}</span><b>${st.pay === 'cash' || !x.pay ? html`${num(x.total)}<i>만원</i>` : html`월 약 ${num(x.pay)}<i>만원</i>`}</b></div>
      <details class="bf__cost"><summary>비용 내역 보기</summary><dl class="rows"><div><dt>차량 가격</dt><dd>${num(v.price)}만원</dd></div>${x.items.map(([n, a]) => html`<div><dt>${n}</dt><dd>${num(a)}만원</dd></div>`)}<div class="is-sum"><dt>총 예상 구매비용</dt><dd><b>${num(x.total)}만원</b></dd></div></dl><p class="sx__fine">확정 비용이 아닌 예상치예요. 할부 조건은 구매비용 화면에서 바꿀 수 있어요.</p></details>
      <button type="button" class="bf__go" data-n>다음</button></div>`);
    if (st.step === 1) return set(b, html`<div class="bf">${head}${dots}<p class="bf__t">인수 방식</p><div class="bf__opt" role="radiogroup">${[['visit', '방문 인수', '매장에서 직접 받아 가요'], ['ship', '탁송', '원하는 곳으로 보내 드려요. 탁송비는 상담 때 확정']].map(([k, l, t]) => html`<button type="button" role="radio" data-g="${k}" aria-checked="${st.get === k}"><b>${l}</b><small>${t}</small></button>`)}</div>
      <p class="bf__k">언제쯤 받고 싶으세요?</p><div class="bf__when" role="radiogroup">${WHEN.map(([k, l]) => html`<button type="button" role="radio" data-w="${k}" aria-checked="${st.when === k}">${l}</button>`)}</div>
      <button type="button" class="bf__go" data-n ${st.get ? '' : raw('disabled')}>다음</button></div>`);
    // 신청 화면: 안심 한 줄(결제 없음 + 대표 확인) → 진행 순서는 필요할 때만 펼침 → 한 화면 신청 양식
    const tags = tr.filter(t => t.k !== 'steps').slice(0, 3);
    return set(b, html`<div class="bf bf--form">${head}${dots}
      <details class="bf__how"><summary>${I.ok}<span><b>지금은 결제되지 않아요.</b> ${d?.name ? `${d.name} ${d.title || '대표'}가 직접 전화드려요.` : '대표가 직접 전화드려요.'}</span><em>진행 순서</em></summary>
        <ol class="bf__flow">${flow.map((t, i) => html`<li><i>${i + 1}</i><span>${t}</span></li>`)}</ol>
        ${tags.length ? html`<p class="bf__tags">${tags.map(t => html`<span>${I.ok}${t.label}</span>`)}</p>` : ''}
        <p class="bf__k">${pi ? '신청한 뒤 원하시면 계약금을 온라인으로 낼 수 있어요.' : '구매 신청은 계약 확정이 아니에요.'}</p></details>
      ${form ? html`<div class="lf" id="cdlf"></div>` : ways(c, v, 'row')}</div>`);
  };
  const s = open('바로구매', paint, (e, { redraw: r }) => {
    const t = e.target;
    if (t.closest('[data-again]')) { st.step = 0; return r(); }
    if (t.closest('[data-later]')) { st.step = 9; return r(); }
    if (t.closest('[data-topay]')) { st.step = 3; r(); return mountPay(); }
    const pg = t.closest('[data-paygo]'); if (pg) return goPay(pg);
    const p = t.closest('[data-p]'); if (p) { st.pay = p.dataset.p; S.pay = st.pay === 'cash' ? 'cash' : 'loan'; return r(); }
    const g = t.closest('[data-g]'); if (g) { st.get = g.dataset.g; return r(); }
    const w = t.closest('[data-w]'); if (w) { st.when = w.dataset.w; return r(); }
    if (t.closest('[data-n]')) { st.step++; r(); if (st.step === 2 && form) {
      const x = calc(), when = WHEN.find(([k]) => k === st.when)?.[1], summary = `결제: ${PAY[st.pay]}${st.pay !== 'cash' ? ` (선수금 ${S.down}%, ${S.months}개월 계산 기준)` : ''} · 인수: ${st.get === 'ship' ? '탁송' : '방문 인수'}${when ? ` · 희망 시기: ${when}` : ''} · 총 예상 ${num(x.total)}만원`;
      leadIn($('#cdlf', s.d), 'intent', ctx, { compact: true, extra: { purpose: `${PAY[st.pay]} · ${st.get === 'ship' ? '탁송' : '방문 인수'}`, summary }, onDone: leadId => {
        try { const m = JSON.parse(localStorage.getItem(BUYKEY) || '{}'); m[v.id] = Date.now(); localStorage.setItem(BUYKEY, JSON.stringify(m)); } catch {}
        opt.onWish?.(true);
        const f = $('#cdlf', s.d), name = f?.querySelector('[name=name]')?.value.trim(), phone = f?.querySelector('[name=phone]')?.value.replace(/\D/g, '');
        if (name && phone) { st.who = { name, phone, leadId }; try { const m = JSON.parse(sessionStorage.getItem(PAYWHO) || '{}'); m[v.id] = st.who; sessionStorage.setItem(PAYWHO, JSON.stringify(m)); } catch {} }
        // 결제를 켠 경우: 신청 다음 단계로 계약금 결제
        if (st.pi && st.pi.open !== false && st.who) setTimeout(() => { st.step = 3; r(); mountPay(); }, 600);
      } });
    } }
  });
  // 결제 설정은 창을 연 뒤 받아 온다(신청 양식을 지우지 않도록 첫 두 단계·완료 화면에서만 다시 그림)
  if (!opt.preview) payInfo(v.id).then(pi => { st.pi = pi; if (st.step === 3) { s.redraw(); mountPay(); } else if (st.step !== 2) s.redraw(); });
  let wg = null;
  async function mountPay() {
    const b = s.d, pi = st.pi, er = $('.bf__err', b); if (!pi || !$('#bfpm', b)) return;
    if (!opt.preview) track('cta', { page: 'car:deposit', v: v.id });
    try { wg = await mountWidget('#bfpm', '#bfag', pi); $('[data-paygo]', b).disabled = false; }
    catch (e) { er.hidden = false; er.textContent = `${e?.message || '결제창을 불러오지 못했어요.'} 대표에게 연락하시면 계약을 도와드려요.`; }
  }
  async function goPay(btn) {
    const er = $('.bf__err', s.d); er.hidden = true; if (!wg || !st.who) return;
    btn.disabled = true; btn.textContent = '결제창 여는 중';
    try { if (!opt.preview) track('cta', { page: 'car:deposit-go', v: v.id }); await wg.pay({ vehicleId: v.id, ...st.who }); }
    catch (e) { er.hidden = false; er.textContent = errMsg(e); btn.disabled = false; btn.textContent = `${num(st.pi.deposit)}만원 결제하기`; }
  }
}

/* 계약금 결제창에서 돌아온 뒤: 서버가 승인(금액·주문 확인)하는 동안 기다림 → 성공·실패·취소 */
async function payResult(ctx, c, r, opt, root) {
  const { v } = ctx, st = { k: r.ok ? 'wait' : r.code === 'PAY_PROCESS_CANCELED' ? 'cancel' : 'fail', msg: r.ok ? '' : r.message, p: null, retry: true, pi: null };
  const paint = b => set(b, html`<div class="bf bf--res" data-res="${st.k}">${carHead(ctx)}${
    st.k === 'wait' ? html`<p class="bf__t">결제를 확인하고 있어요</p><p class="fin__p" role="status">잠시만 기다려 주세요.</p>`
    : st.k === 'ok' ? html`<p class="bf__t">계약금 결제가 끝났어요</p>
      <dl class="rows"><div><dt>계약금</dt><dd><b>${num(st.p.deposit)}만원</b></dd></div><div><dt>결제 수단</dt><dd>${st.p.method || '-'}</dd></div><div><dt>주문번호</dt><dd>${st.p.orderId}</dd></div></dl>
      ${st.p.test ? html`<p class="bf__test">테스트 결제라 실제 돈은 나가지 않았어요.</p>` : ''}
      <p class="fin__p">이 차는 이제 계약 진행 중이에요. 대표가 곧 전화로 계약 일정을 알려 드려요.</p>${refundBox(st.pi)}
      ${st.p.receiptUrl ? html`<a class="bf__link" href="${st.p.receiptUrl}" target="_blank" rel="noopener">영수증 보기</a>` : ''}${ways(c, v)}`
    : html`<p class="bf__t">${st.k === 'cancel' ? '결제를 취소했어요' : '결제하지 못했어요'}</p>
      ${st.k === 'fail' && st.msg ? html`<p class="fin__p">${st.msg}</p>` : ''}<p class="bf__safe">${I.ok}<span><b>돈은 나가지 않았어요.</b> 구매 신청은 그대로 접수돼 있어요.</span></p>
      ${st.retry && payWho(v.id) ? html`<button type="button" class="bf__go" data-retry>다시 결제하기</button>` : ''}${ways(c, v)}`}</div>`);
  const s = open(r.ok ? '계약금 결제' : '결제 결과', paint, e => { if (e.target.closest('[data-retry]')) { s.close(); setTimeout(() => ctx.buy(3), 220); } });
  st.pi = await payInfo(v.id);
  if (!r.ok) {
    if (!opt.preview) track('cta', { page: `car:deposit-${st.k}`, v: v.id });
    if (r.orderId) payCall('abort', { orderId: r.orderId, code: r.code, message: r.message }).catch(() => {});
    return s.redraw();
  }
  try {
    st.p = await payCall('confirm', { orderId: r.orderId, paymentKey: r.paymentKey, amount: r.amount }); st.k = 'ok';
    if (!opt.preview) track('cta', { page: 'car:deposit-ok', v: v.id });
    // 이 화면에서도 바로 '계약 진행 중'으로 보이게
    const bb = $('[data-buy]', root); if (bb) { bb.outerHTML = '<button type="button" class="cta__buy" data-buy disabled>계약 진행 중</button>'; }
  } catch (e) { st.k = 'fail'; st.msg = errMsg(e); st.retry = e?.details?.code !== 'taken'; }
  s.redraw();
}

/* 영상: 누른 뒤에만 재생기를 만들고, 창을 닫으면 멈춘다(동시 재생 없음) */
function playVideo(x, v, opt) {
  if (!x) return;
  if (opt.preview && opt.fixture && x.url === opt.fixture.video) {
    const s = open(x.title, b => set(b, html`<div class="vd__play"><video src="${x.url}" controls playsinline preload="metadata" style="width:100%;height:100%"></video></div>`));
    s.d.classList.add('wsh--video');
    return;
  }
  if (!opt.preview) track('video', { page: 'car', v: x.yt || v.id });
  if (!x.yt) return window.open(x.url, '_blank', 'noopener');
  const s = open(x.title || '차량 영상', b => set(b, html`<div class="vd__play ${/\/shorts\//.test(x.url) ? 'is-tall' : ''}"><iframe src="https://www.youtube-nocookie.com/embed/${x.yt}?autoplay=1&playsinline=1&rel=0" title="${x.title || '차량 영상'}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>${x.model ? html`<p class="sx__fine">다른 차량을 촬영한 모델 소개 영상입니다.</p>` : ''}`));
  s.d.classList.add('wsh--video');
}
/* 증빙 문서: 이미지는 크게 보기, PDF는 새 창 */
function openDoc(d, v, opt) {
  if (!d) return; if (!opt.preview) trackOnce('report', `${v.id}:doc:${d.id}`, { page: 'car:doc', v: v.id });
  if (d.pdf || /\.pdf($|\?)/i.test(d.path || '')) return window.open(d.url, '_blank', 'noopener');
  openViewer([{ src: d.url, low: d.url, label: d.title }], 0);
}
function valueSheet(v, e, val, opt) {
  if (!val) return;
  if (!opt.preview) track('cta', { page: 'car', v: 'market_detail_open' });
  const ask = val.kind !== 'deal';
  const summary = e.level === 'none' ? null : diffText(e);
  const range = [val.lo, val.med, val.hi].every(p => Number.isFinite(Number(p)) && p > 0)
    ? `${num(val.lo)} · ${num(val.med)} · ${num(val.hi)}만원` : '';
  open('시세 분석 근거', b => set(b, html`${summary ? html`<p class="fin__p"><b>${summary.text}</b><br>${summary.detail}</p>` : ''}
    <dl class="rows">${row('비교 모델', val.model ? `${val.model} ${val.trim || '전체 트림'}` : val.cond)}${row('비교 연식', val.years && `${val.years[0]}~${val.years[1]}년식`)}${row('주행거리 범위', val.kms ? `${num(val.kms[0])}~${num(val.kms[1])}km` : val.model ? '제한 없음' : '')}
    ${row('분석 기간', ask ? `${val.asOf} 기준 판매 중인 매물` : val.asOf)}${row('비교 매물 수', `${val.n}대`)}${row('가격 종류', ask ? '판매 희망가(호가)' : '실거래가')}${row('최저 · 중앙값 · 최고', range)}${row('출처', val.sources)}${row('데이터 기준일', val.asOf)}</dl>
    <p class="sx__fine">${ask ? '매물 호가는 판매자가 올린 희망 가격이라 실제 거래 가격과 다를 수 있어요. ' : ''}중앙값은 가격을 순서대로 세웠을 때 가운데 값이에요. 같은 트림 매물이 3대보다 적으면 같은 모델·연식으로 넓혀 비교해요. 비교 매물이 3대 미만이거나 60일이 지난 자료는 평가하지 않아요.</p>`));
}
/* 유사 매물 비교: 이 차 + 조건이 가장 가까운 실제 매물 2~3대(가격으로 고르지 않음). 없는 값은 '미확인'. 비교 매물이 유리한 항목도 그대로 */
function cmpSheet(ctx, opt) {
  const { v } = ctx, val = ctx.eval.val, comps = (val?.comps || []).slice(0, 3);
  if (!opt.preview) track('cta', { page: 'car', v: 'value_comparison_open' });
  if (!comps.length) return open('유사 매물 비교', b => set(b, html`<p class="fin__p">비교할 실제 매물 자료를 모으고 있어요. 자료가 모이면 이 차와 조건이 가까운 매물 2~3대를 나란히 보여 드려요.</p>`));
  const U = '미확인', ap = v.tesla?.ap, opt1 = ['fsd', 'eap'].includes(ap) && v.tesla?.applied === 'yes' ? (ap === 'fsd' ? 'FSD' : 'EAP') : v.tesla?.ap === 'basic' ? '기본 오토파일럿' : U;
  const acc = v.condition?.accident?.v === 'none' ? '무사고' : v.condition?.accident?.v === 'yes' ? '이력 있음' : U;
  const cols = [{ me: true, h: '이 차량', price: v.price, year: v.year, km: v.km, trim: v.trim, soh: v.ev?.soh != null ? `${v.ev.soh}%` : U, opt: opt1, acc }, ...comps.map((x, i) => ({ h: `매물 ${String.fromCharCode(65 + i)}`, price: x.price, year: x.year, km: x.km, trim: x.trim, soh: U, opt: U, acc: U }))];
  const best = k => Math.min(...cols.map(x => x[k]).filter(x => x != null)), lowP = best('price'), lowK = best('km'), newY = Math.max(...cols.map(x => x.year || 0));
  const R = [['가격', x => x.price ? html`<b class="${x.price === lowP ? 'is-best' : ''}">${num(x.price)}만원</b>` : U], ['연식', x => x.year ? html`<span class="${x.year === newY ? 'is-best' : ''}">${x.year}년</span>` : U], ['주행거리', x => x.km != null ? html`<span class="${x.km === lowK ? 'is-best' : ''}">${num(x.km)}km</span>` : U], ['트림', x => x.trim ? html`<small>${x.trim}</small>` : U], ['배터리', x => x.soh], ['옵션', x => x.opt], ['사고', x => x.acc]];
  open('유사 매물 비교', b => set(b, html`<div class="vc" style="--n:${cols.length}"><div class="vc__r vc__h"><span></span>${cols.map(x => html`<b class="${x.me ? 'is-me' : ''}">${x.h}</b>`)}</div>
    ${R.map(([l, f]) => html`<div class="vc__r"><span>${l}</span>${cols.map(x => html`<span class="${x.me ? 'is-me' : ''} ${f(x) === U ? 'is-u' : ''}">${f(x)}</span>`)}</div>`)}</div>
    <p class="sx__fine">비교 매물은 ${val.sources || '외부 매물 자료'}에서 연식·주행거리·트림이 이 차와 가장 가까운 순으로 골랐어요. 가격은 ${val.kind === 'deal' ? '실거래가' : '판매 희망가(호가)'} 기준이에요. 확인할 수 없는 외부 매물의 배터리·옵션·사고 정보는 미확인으로 표시해요. ${val.asOf} 기준.</p>`));
}

/* ASK PARTNERS 답변 창: 대화처럼 쌓는다. 질문(오른쪽) → 답(근거 표시 → 결론 → 근거 → 고려할 점 → 출처) → 관련 화면 + 대표에게 묻기.
   아래 입력창은 늘 고정: 자유 질문이 켜져 있으면 이어서 질문(앞선 대화 2개를 함께 보냄), 꺼져 있으면 대표에게 상담으로 */
const GO = { price: ['시세 분석 보기', 'sec'], why: ['대표가 고른 이유', 'sec'], opts: ['주요 옵션 보기', 'sec'], check: ['대표 점검 보기', 'sec'], hist: ['과거이력 보기', 'sec'], spec: ['상세정보 보기', 'sec'], cost: ['구매비용 계산하기', 'sh'], visit: ['방문예약', 'cta'], buy: ['바로구매', 'cta'], consult: ['대표에게 물어보기', 'cta'], cars: ['다른 차량 보기', 'link'] };
const TURNS = 3; // 창에 남겨 두는 앞선 대화 수(AI에는 2개만 보낸다)
async function askSheet(ctx, c, form, opt, q, calc, go) {
  const { v } = ctx, id = v.id, T = (page, x = {}) => !opt.preview && track('ask', { page, v: id, ...x });
  const cx = { ...ctx, calc };
  const goOf = a => a?.go && GO[a.go] && (a.go !== 'buy' || !ctx.wait) && (GO[a.go][1] !== 'sec' || ctx.keys.includes(a.go)) && (a.go !== 'cost' || v.price) ? a.go : '';
  const tag = t => t.ai ? `AI 답변 · ${t.a.src || '이 차 등록 정보'} 기준` : t.pre ? `대표 검토 답변${t.a.src ? ` · ${t.a.src}` : ''}` : `${t.a.src || '이 차 등록 정보'} 기준`;
  const dock = st => html`<div class="ak__dock"><form class="ak__f" data-askf2><input name="q" maxlength="200" placeholder="${ctx.live ? (st.q ? '이어서 편하게 물어보세요' : '무엇이든 편하게 물어보세요') : '대표에게 직접 질문하기'}" aria-label="직접 질문" enterkeyhint="send" autocomplete="off"><button type="submit" aria-label="질문 보내기">${I.up}</button></form>
    ${st.q ? '' : html`<p class="ak__by">${ctx.live ? 'AI가 이 차의 등록 정보로 바로 답해요. 확인되지 않은 건 추측하지 않아요.' : '직접 쓴 질문은 대표가 문자·전화로 답해 드려요.'}</p>`}</div>`;
  // 부담 없게: 관련 화면·대표 확인은 같은 크기의 옅은 버튼(강요하지 않음)
  const acts = (a, last) => {
    const g = goOf(a), cs = !!form && g !== 'consult';
    if (!last || (!g && !cs)) return '';
    return html`<div class="aa__acts${g && cs ? ' is-2' : ''}">${g ? html`<button type="button" class="aa__go aa__go--sub" data-aago="${g}">${GO[g][0]}</button>` : ''}${cs ? html`<button type="button" class="aa__go aa__go--sub" data-aago="consult">${I.chat}대표에게 확인</button>` : ''}</div>`;
  };
  const turn = (t, last) => html`<div class="aa__t${last ? ' aa__now' : ''}"><p class="aa__q">${t.q}</p>${!t.a ? '' : html`<div class="ab"><span class="ab__av">${I.ai}</span>${last ? html`<div class="ab__b aa__a">
      <p class="aa__c">${t.a.c}</p>
      ${t.a.r?.length ? html`<ul class="aa__r">${t.a.r.map(x => html`<li>${x}</li>`)}</ul>` : ''}
      ${t.a.cars?.length ? html`<ul class="aa__cars">${t.a.cars.map(x => html`<li><a href="../car/?id=${x.id}"><b>${x.name}</b><small>${[x.year && `${x.year}년식`, x.km != null && `${num(x.km)}km`].filter(Boolean).join(' · ')}</small><em>${num(x.price)}만원</em></a></li>`)}</ul>` : ''}
      ${t.a.w?.length ? html`<div class="aa__w"><p>함께 확인할 점</p><ul>${t.a.w.map(x => html`<li>${x}</li>`)}</ul></div>` : ''}
      <p class="aa__tag${t.ai ? ' is-ai' : ''}">${tag(t)}</p>
      ${acts(t.a, last)}</div>` : html`<p class="ab__b aa__pc">${t.a.c}</p>`}</div>`}</div>`;
  const paint = (b, st) => {
    if (!st.q) return set(b, html`<div class="aa ak">${askHome(cx)}${dock(st)}</div>`);
    const asked = new Set([...st.log.map(t => t.k), st.k]), more = questions(cx).filter(x => !asked.has(x.k)).slice(0, 3);
    set(b, html`<div class="aa"><button type="button" class="aa__home" data-akhome>${I.ai}질문 목록</button>
      ${st.log.map(t => turn(t, false))}
      ${st.wait ? html`<div class="aa__t aa__now"><p class="aa__q">${st.q}</p><div class="ab"><span class="ab__av">${I.ai}</span><p class="ab__b aa__ld" role="status"><i></i><i></i><i></i><span class="vh">답변을 준비하고 있어요</span></p></div></div>`
        : st.a ? turn(st, true) : html`<div class="aa__t aa__now"><p class="aa__q">${st.q}</p><div class="ab"><span class="ab__av">${I.ai}</span><div class="ab__b aa__a"><p class="aa__c">${st.err || '지금은 답하기 어려워요.'}</p>${ways(c, v)}${form ? html`<div class="aa__acts"><button type="button" class="aa__go aa__go--sub" data-aago="consult">대표에게 질문 보내기</button></div>` : ''}</div></div></div>`}
      ${more.length && !st.wait ? html`<p class="aa__more">다른 질문</p>${askRows(cx, more)}` : ''}
      ${dock(st)}</div>`);
  };
  const st = { k: '', q: '', a: null, wait: false, err: '', ai: false, pre: false, log: [] };
  // 새 질문이 창 위쪽에 오게(앞선 대화는 위로 밀려 올라간다)
  const toNow = () => requestAnimationFrame(() => { const b = s.d.querySelector('.wsh__body'), n = b?.querySelector('.aa__now'); if (b && n) b.scrollTo({ top: Math.max(0, n.offsetTop - b.offsetTop - 8), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); });
  const s = open('ASK PARTNERS', b => paint(b, st), async (e, { redraw, close }) => {
    const x = e.target.closest('[data-q]'); if (x) { await resolve({ k: x.dataset.q }); return; }
    const u = e.target.closest('[data-use]'); if (u) { await resolve({ free: u.dataset.use }); return; }
    if (e.target.closest('[data-akhome]')) { Object.assign(st, { k: '', q: '', a: null, err: '', ai: false, pre: false, log: [] }); redraw(); s.d.querySelector('.wsh__body')?.scrollTo(0, 0); return; }
    const gb = e.target.closest('[data-aago]'); if (!gb) return; const k = gb.dataset.aago; T(`ask:go-${k}`);
    close(); setTimeout(() => {
      if (k === 'visit') return visitSheet(ctx, c, form, opt); if (k === 'buy') return $('[data-buy]')?.click();
      if (k === 'cars') return opt.fixture ? toast('개발 미리보기에서는 다른 화면으로 이동하지 않습니다') : location.assign('../cars/');
      if (k === 'consult') return consultSheet(ctx, c, form, opt, null, {}, st.q);
      if (k === 'cost') return ctx.openCost?.();
      go(ctx.keys.indexOf(k), 'jump');
    }, 220);
  });
  s.d.classList.add('wsh--full', 'wsh--ask');
  s.d.addEventListener('submit', e => { if (!e.target.matches('[data-askf2]')) return; e.preventDefault(); const qq = normQ(e.target.q.value); if (qq.length >= 2) { e.target.q.blur(); resolve({ free: qq }); } });
  if (!q) {
    if (!opt.preview) trackOnce('ask', `${id}:open`, { page: 'ask:open', v: id });
    // 대표가 공개한 검토 답변은 창을 처음 열 때 받는다
    if (!ctx.qaAsked && opt.loadQa) { ctx.qaAsked = true; opt.loadQa().then(r => { if (r?.items?.length) { ctx.qa = r; if (!st.q) s.redraw(); } }).catch(() => {}); }
    return;
  }
  async function resolve(x) {
    // 답이 있던 앞 질문은 대화로 남긴다(오류·대기는 남기지 않음)
    if (st.q && st.a?.c) st.log = [...st.log, { k: st.k, q: st.q, a: st.a, ai: st.ai, pre: st.pre }].slice(-TURNS);
    Object.assign(st, { k: x.k || '', a: null, err: '', wait: false, ai: false, pre: false });
    if (x.free) {
      st.q = x.free; T('ask:custom');
      if (!opt.fixture) logAsk(id, x.free);
      if (!ctx.live) { s.close(); return setTimeout(() => consultSheet(ctx, c, form, opt, null, {}, x.free), 220); }
      st.wait = true; s.redraw(); toNow();
      const h = st.log.slice(-2).map(t => ({ q: t.q, c: t.a.c }));
      const r = await opt.askLive?.(id, x.free, h).catch(() => null); st.wait = false;
      if (r) { st.a = r; st.ai = true; logAsk(id, x.free, r.c || ''); T('ask:answer'); } else st.err = '지금은 AI가 답하기 어려워요. 대표가 직접 답해 드릴게요.';
      s.redraw(); return toNow();
    }
    const item = questions(cx).find(y => y.k === x.k); if (!item) return; st.q = item.q; T(`ask:q-${x.k.replace(/\d+$/, '')}`);
    if (item.pre) { st.a = { c: item.pre.c, r: item.pre.r, w: item.pre.w, go: item.pre.go, src: item.pre.src || 'PARTNERS 검토 답변' }; st.pre = true; }
    else if (x.k === 'similar') { st.wait = true; s.redraw(); toNow(); const list = await opt.loadListed?.().catch(() => null); st.wait = false; const cars = similar(v, list); st.a = cars.length ? { c: `비슷한 가격대 매물이 ${cars.length}대 있어요.`, cars, go: 'cars', src: '현재 판매 중 매물' } : { c: '지금은 비슷한 가격대(±15%) 매물이 없어요.', go: 'consult' }; }
    else st.a = answer(x.k, cx);
    if (st.a?.c && !opt.fixture) logAsk(id, st.q, st.a.c);
    T('ask:answer'); s.redraw(); toNow();
  }
  await resolve(q);
}
export { TOC as SECTION_NAMES };
// 지금 보고 있는 화면 번호(관리자 미리보기에서 다시 그려도 유지)
export const currentSection = root => +root.dataset.sec || 0;
export const toastSoon = toast;
