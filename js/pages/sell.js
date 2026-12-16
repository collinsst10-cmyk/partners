// 내 차 판매: 진입 → STEP 01 차량 정보 → STEP 02 상담 신청(휴대전화 인증) → 접수 완료. 내 견적 조회·추가 정보 제출.
// 고객용 견적은 sellQuotes(본인만 읽기), 관리자 상담은 기존 leads(type sell)에 같은 번호로 함께 쓴다(sellauth.js).
// 예상 가격은 보여주지 않는다. 대표 제안 가격과 실차 확인 후 최종 매입가는 구분해서 보인다.
import { $, html, set, raw, toast, num } from '../core/util.js';
import { leadForm, shrink } from '../core/leadform.js';
import { pickSelects, openPick } from '../core/picksheet.js';
import { configured } from '../core/firebase.js';
import * as api from '../core/public-api.js';
import { CONSENT, fullName } from '../core/model.js';
import { contactLinks } from '../core/detail.js';
import { to, setNavBack } from '../core/site.js';
import { onBack } from '../core/back.js';
import { sid, src, track, trackOnce } from '../core/track.js';
import * as M from '../core/member.js';
import * as A from '../core/sellauth.js';
import { SELL_MODELS, KM, UNKNOWN, GROUPS, yearsFor, trimsFor, prune, countMore, groupCount, visible, moreRows, PURPOSE, TIMING, CUSTOMER_STATUS, quoteId } from '../core/sellspec.js';

const svg = (d, w = 20) => raw(`<svg viewBox="0 0 24 24" width="${w}" height="${w}" aria-hidden="true">${d}</svg>`);
const I = {
  ok: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16),
  down: svg('<path d="M6 9l6 6 6-6"/>', 18),
  next: svg('<path d="M9 6l6 6-6 6"/>', 18),
  back: svg('<path d="M15 6l-6 6 6 6"/>', 18),
  cam: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>', 14),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 20),
  // 판매 목적 아이콘: 판매 = ₩ 동전, 교체 = 순환 화살표, 가격 확인 = 돋보기+체크
  sell: svg('<circle cx="12" cy="12" r="9"/><path d="M7.6 8.2l1.9 7.6 2.5-6.3 2.5 6.3 1.9-7.6M6.8 11.6h10.4"/>', 24),
  switch: svg('<path d="M19.5 9A8 8 0 0 0 5.2 7.5M4.5 15a8 8 0 0 0 14.3 1.5"/><path d="M5 3.5v4h4M19 20.5v-4h-4"/>', 24),
  price: svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.3 15.3L20 20M7.8 10.6l1.9 1.9 3.3-3.6"/>', 24),
  shield: svg('<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M8.8 12l2.2 2.2 4.2-4.4"/>', 18),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>', 18),
  talk: svg('<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/><path d="M20 20a3 3 0 0 1-3 2h-3"/>', 18),
  add: svg('<path d="M12 5v14M5 12h14"/>', 18),
  grid: svg('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>', 18),
};
const IMG = l => to(`assets/lineup/model-${l.toLowerCase()}.webp?v=2`);
const DRAFT = 'sell.draft2';
const ymd = t => { const s = t?.seconds ? new Date(t.seconds * 1000) : null; return s ? `${s.getFullYear()}.${s.getMonth() + 1}.${s.getDate()}` : ''; };
const dstr = s => String(s || '').replaceAll('-', '.');
const kmText = k => k === UNKNOWN ? '주행거리 모름' : `${k} km`;
const carLine = (c, more) => [c.model, c.trim && c.trim !== UNKNOWN ? c.trim : '', c.year && `${c.year}년식`, c.km && kmText(c.km)].filter(Boolean).join(' · ') + (more ? ` · 상세 ${more}개` : '');
// 전화번호 입력: 숫자만 받아 010-1234-5678 모양으로
const telFmt = v => { const d = String(v || '').replace(/\D/g, '').slice(0, 11); return d.length < 4 ? d : d.length < 8 ? `${d.slice(0, 3)}-${d.slice(3)}` : `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}`; };
// STEP 02 판매 목적 이름과 목적별 신청 버튼
const PLABEL = { sell: '차량 판매', switch: '테슬라 교체', price: '내 차 가격 확인' };
const CTA = { sell: '매입 견적 요청하기', switch: '차량 교체 상담받기', price: '내 차 견적 알아보기' };
const MASCOT = 'assets/brand/partners-mascot.webp';
// 같은 너비 칸(내용 수에 맞춰 2~5열)
const cols = n => n <= 3 ? n : n === 4 ? 4 : n === 5 ? 5 : 3;
const chip = (k, v, on, label = v, extra = '') => html`<button type="button" class="sq-c" data-k="${k}" data-v="${v}" aria-pressed="${on ? 'true' : 'false'}">${extra}<span>${label}</span></button>`;

export default async function (root, ctx) {
  const { home, dealer } = ctx;
  if (!configured || home.formsOpen !== true) { set(root, html`<section class="pg pg--form"><div class="pg__head"><h1>내 차 판매</h1></div><div id="lf"></div></section>`); return leadForm($('#lf'), 'sell', ctx); }
  document.body.classList.add('sq-page');
  const c = contactLinks(dealer, home);

  // 차량 상세의 '대차'로 들어오면 보던 차량을 함께 접수한다
  const q = new URLSearchParams(location.search), vid = /^[a-z0-9]{6,40}$/i.test(q.get('car') || '') ? q.get('car') : '';
  let wantCar = null;
  if (vid) api.getCarInfo(vid).then(x => { if (x && x.status !== 'sold') { wantCar = { id: vid, name: `${fullName(x)} (${x.stockNo})`.slice(0, 80) }; if (!st.purposeSet) st.purpose = 'switch'; } }).catch(console.error);

  // 입력 상태: 차량 정보·판매 계획만 이 기기에 남겨 중간에 닫았다 다시 와도 이어서 쓴다.
  // 휴대전화 번호·인증번호는 저장하지 않는다(메모리에만). 사진도 메모리만
  const blank = () => ({ car: { model: '', trim: '', year: '', km: '' }, more: {}, purpose: 'sell', want: [], timing: '', ad: false, consent: false, open: '', detail: false });
  let st = blank(), phone = '';
  try { const d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); if (d) { delete d.phone; delete d.addFor; Object.assign(st, d); } } catch { /* 저장본 없음 */ }
  const save = () => { try { const { addFor, ...x } = st; localStorage.setItem(DRAFT, JSON.stringify(x)); } catch { /* 저장 불가 */ } };
  // 대표 이름·캐릭터(운영관리 › 대표 프로필 공개 항목, 없으면 판매자 정보)
  let prof = null;
  if (configured) api.getRepresentativeProfile().then(p => { prof = p; const el = $('.sq-trust', root); if (el) set(el, trustIn()); }).catch(() => {});
  // 퍼널 분석(개인정보 없이 단계 이름만). 업무앱 시장분석 › 내 차 판매 단계에서 본다
  const ev = (k, v) => track('cta', { page: 'sell_' + k, ...(v ? { v: String(v).slice(0, 40) } : {}) });
  let pics = [], who = null, conf = null, quotes = null, member = null;
  A.me().then(x => { who = x; if (['s2', 'my'].includes(view()) && !$('#sqsheet>*', root)) draw(false); }).catch(() => {});

  const view = () => location.hash.replace(/^#/, '').split('/')[0] || 'entry';
  const go = h => { if (location.hash === '#' + h) draw(); else location.hash = h; };
  // 내 견적은 열 때마다 새로 읽는다(대표가 바꾼 상태·가격 반영)
  let hops = 0;
  addEventListener('hashchange', () => { hops++; if (view() === 'my') quotes = null; draw(); });
  // 헤더 뒤로 화살표(내 견적 조회·추가 정보·완료 화면): 온 단계로, 바로 열었으면 한 단계 위로
  const sellBack = () => { if (hops && view() !== 'done') return history.back(); const up = view() === 'add' ? '#my' : ''; history.replaceState(null, '', location.pathname + location.search + up); draw(); };

  /* ---------- 진입 ---------- */
  // 차 사진은 HOME 히어로와 같은 이미지(차체 + 헤드라이트 레이어). 비율 그대로, 남는 높이 안에서 가로 최대
  const hero = () => html`<div class="sq-hero"><div class="sq-car">
      <picture><source type="image/avif" srcset="${to('assets/hero/hero-car-900.avif')} 900w, ${to('assets/hero/hero-car-1710.avif')} 1710w" sizes="(min-width:600px) 560px, 100vw"><img class="sq-car__body" src="${to('assets/hero/hero-car-900.webp')}" srcset="${to('assets/hero/hero-car-900.webp')} 900w, ${to('assets/hero/hero-car-1710.webp')} 1710w" sizes="(min-width:600px) 560px, 100vw" alt="" width="1710" height="916" fetchpriority="high"></picture>
      <picture><source type="image/avif" srcset="${to('assets/hero/hero-lamps-900.avif')} 900w, ${to('assets/hero/hero-lamps-1710.avif')} 1710w" sizes="(min-width:600px) 560px, 100vw"><img class="sq-car__lamps" src="${to('assets/hero/hero-lamps-900.webp')}" srcset="${to('assets/hero/hero-lamps-900.webp')} 900w, ${to('assets/hero/hero-lamps-1710.webp')} 1710w" sizes="(min-width:600px) 560px, 100vw" alt="" width="1710" height="916"></picture>
      <i class="sq-car__beam sq-car__beam--l"></i><i class="sq-car__beam sq-car__beam--r"></i>
    </div></div>`;
  const entry = () => html`<section class="sq sq-entry">
    ${hero()}
    <div class="sq-entry__in">
      <p class="sq-eyebrow">SELL YOUR TESLA</p>
      <h1>당신의 테슬라,<br>얼마일까요?</h1>
      <p class="sq-entry__sub">테슬라의 가치를 누구보다 잘 아는 곳.</p>
      <ul class="sq-points">${[['대표 직접 매입', I.shield], ['실차 확인 견적', I.search], ['차량 교체 상담', I.switch]].map(([t, i]) => html`<li>${i}<span>${t}</span></li>`)}</ul>
      <div class="sq-entry__cta"><a class="sq-btn sq-btn--red sq-btn--go" href="#s1">내 차 가격 알아보기${I.next}</a><a class="sq-text" href="#my">내 견적 조회${I.next}</a></div>
    </div>
  </section>`;
  // 헤드라이트: 레이어 이미지가 준비되면 한 번 켠다(로딩이 늦어도 꺼진 채 튀지 않게)
  const light = () => {
    const car = $('.sq-car', root), l = $('.sq-car__lamps', root);
    if (!car || !l) return;
    const on = () => requestAnimationFrame(() => car.classList.add('is-lit'));
    l.complete && l.naturalWidth ? on() : l.addEventListener('load', on, { once: true });
  };

  /* ---------- 상세 정보(아코디언) ---------- */
  function fieldHtml(f, m, y, more) {
    const v = more[f.k];
    if (['one', 'many', 'color'].includes(f.t)) {
      const o = f.o(m, y), on = x => Array.isArray(v) ? v.includes(x) : v === x;
      if (!o.length) return '';
      return html`<div class="sq-f"><p class="sq-f__l">${f.l}${f.t === 'many' ? html` <small>여러 개 선택</small>` : ''}</p><div class="sq-grid ${f.t === 'color' ? 'sq-grid--color' : ''}" style="--n:${f.t === 'color' ? 2 : cols(o.length)}">${o.map(x => Array.isArray(x)
        ? chip(f.k, x[0], on(x[0]), x[0], html`<i class="sq-sw" style="background:${x[1]}"></i>`) : chip(f.k, x, on(x)))}</div></div>`;
    }
    const attrs = f.t === 'num' ? raw(`inputmode="numeric" maxlength="${f.max}"`) : f.t === 'month' ? raw('type="month"') : f.t === 'date' ? raw('type="date"') : '';
    if (f.t === 'area') return html`<label class="sq-f"><span class="sq-f__l">${f.l}</span><textarea data-in="${f.k}" rows="2" maxlength="${f.max}" placeholder="수리 이력, 보관 상태 등">${v || ''}</textarea></label>`;
    return html`<label class="sq-f sq-f--in"><span class="sq-f__l">${f.l}</span><span class="sq-in"><input data-in="${f.k}" ${attrs} value="${v || ''}" ${f.t === 'num' ? raw('placeholder="모르면 비워 두세요"') : ''}>${f.u ? html`<em>${f.u}</em>` : ''}</span></label>`;
  }
  function detailHtml(s, photos = true) {
    const n = countMore(s.more);
    return html`<details class="sq-more" ${s.detail ? raw('open') : ''}><summary><span><b>상세 정보 추가</b><small>더 정확한 견적을 위해</small></span><em class="sq-cnt" ${n ? '' : raw('hidden')}>${n}개 입력</em>${I.down}</summary>
      <div class="sq-more__in">${groupsHtml(s, photos)}</div></details>`;
  }
  function groupsHtml(s, photos = true) {
    const { model: m, year: y } = s.car;
    return html`${GROUPS.map(g => {
        const fs = g[2].filter(f => visible(f, m, y)); if (!fs.length) return '';
        const k = groupCount(g, s.more);
        return html`<details class="sq-gp" data-g="${g[0]}" ${s.open === g[0] ? raw('open') : ''}><summary><b>${g[1]}</b><small>${k ? `${k}개 입력` : g[2].map(f => f.l).join(' · ')}</small>${I.down}</summary><div class="sq-gp__in">${fs.map(f => fieldHtml(f, m, y, s.more))}</div></details>`;
      })}${photos ? html`<details class="sq-gp" data-g="pic" ${s.open === 'pic' ? raw('open') : ''}><summary><b>사진·증빙</b><small>${pics.length ? `${pics.length}장 선택` : '외관·계기판·진단서 등 최대 12장'}</small>${I.down}</summary><div class="sq-gp__in">${picsHtml()}</div></details>` : ''}
      <p class="sq-more__note">모르는 항목은 비워 두세요. 비운 항목을 무사고·정상으로 판단하지 않습니다.</p>`;
  }
  const picMax = () => 12 - (st.addFor?.photos || 0);
  const picsHtml = () => html`<div class="sq-pics">${pics.map((p, i) => html`<div class="sq-pic"><img src="${p.url}" alt="선택한 사진 ${i + 1}"><button type="button" data-rm="${i}" aria-label="사진 ${i + 1} 지우기">${I.x}</button></div>`)}${pics.length < picMax() ? html`<label class="sq-pic sq-pic--add">${I.cam}<span>사진 추가</span><input type="file" accept="image/*" multiple class="sr" data-pics></label>` : ''}</div>`;

  /* ---------- 신청 화면 틀: 전체 화면(공통 메뉴·MEMBERS 숨김). 로고·닫기 / 2단계 진행률 / 본문 / 아래 버튼 ---------- */
  const prog = n => html`<div class="sq-prog" role="progressbar" aria-label="진행" aria-valuemin="1" aria-valuemax="2" aria-valuenow="${n}"><i class="is-on"></i><i class="${n > 1 ? 'is-on' : ''}"></i></div>`;
  const shell = (n, body, foot) => html`<div class="sf" data-step="${n}">
    <header class="sf-hd"><a class="sf-logo" href="${to('')}">PARTNERS</a><button type="button" class="sf-x" data-close aria-label="닫기">${I.close}</button></header>${prog(n)}
    <form class="sq sf-body" id="sqf" novalidate data-step="${n}">${body}<p class="sq-err" role="alert"></p></form>
    <footer class="sf-ft">${foot}</footer><div id="sqsheet"></div></div>`;
  // 상세 정보 요약 한 줄(입력한 값 앞쪽 몇 개)
  const brief = more => moreRows(more).flatMap(r => r[1].map(x => x[1])).slice(0, 3).join(' · ');
  const sel = (name, ok, ph, list, cur, label = x => x) => html`<span class="sq-sel"><select name="${name}" ${ok ? '' : raw('disabled')} aria-label="${name === 'year' ? '연식' : '트림'}"><option value="">${ph}</option>${list.map(x => html`<option value="${x}" ${cur === x ? raw('selected') : ''}>${label(x)}</option>`)}</select>${I.down}</span>`;

  /* ---------- STEP 01 ---------- */
  const s1 = () => {
    const { model: m, year: y, trim, km } = st.car, ys = yearsFor(m), ts = m && y ? trimsFor(m, y) : [], n = countMore(st.more), ok = m && y && trim && km;
    return shell(1, html`<header class="sq-hd"><small>STEP 01</small><h1>내 차량 정보</h1></header>
      ${member?.length ? html`<div class="sq-member"><p><b>MEMBERS</b> 구매 차량 불러오기</p><div class="sq-grid" style="--n:${Math.min(member.length, 2)}">${member.map((x, i) => html`<button type="button" class="sq-c" data-mcar="${i}"><span>${x.label}</span></button>`)}</div></div>` : ''}
      <fieldset class="sq-g" data-req="model"><legend>모델</legend><div class="sq-models">${SELL_MODELS.map(([v, l]) => html`<button type="button" class="sq-m" data-k="model" data-v="${v}" aria-pressed="${m === v ? 'true' : 'false'}" aria-label="${v}"><img src="${IMG(l)}" alt="" width="480" height="360"><b>${l}</b></button>`)}</div></fieldset>
      <div class="sq-two"><label class="sq-g" data-req="year"><span class="sq-lg">연식</span>${sel('year', !!m, m ? '연식 선택' : '모델 먼저', ys, y, x => `${x}년`)}</label>
        <label class="sq-g" data-req="trim"><span class="sq-lg">트림</span>${sel('trim', !!y, y ? '트림 선택' : '연식 먼저', ts, trim, x => x === UNKNOWN ? '잘 모르겠어요' : x)}</label></div>
      <fieldset class="sq-g" data-req="km"><legend>주행거리 <small>km</small></legend><div class="sq-grid" style="--n:3">${[...KM, UNKNOWN].map(x => chip('km', x, km === x, x === UNKNOWN ? '잘 모르겠어요' : x))}</div></fieldset>
      <button type="button" class="sq-row" data-sheet="more"><span><b>상세 정보 추가 <small>선택</small></b><small>${n ? brief(st.more) : '주행 보조·사고 이력·배터리·사진 등'}</small></span>${n ? html`<em class="sq-cnt">${n}개</em>` : ''}${I.next}</button>`,
      html`<button type="button" class="sq-btn sq-btn--red" data-go="s2" ${ok ? '' : raw('aria-disabled="true"')}>다음</button>`);
  };

  /* ---------- STEP 02 ---------- */
  const trustIn = () => {
    const name = String(prof?.name || dealer?.name || '').trim(), role = String(prof?.title || '대표').trim();
    return html`<img src="${prof?.mascotUrl || to(MASCOT)}" alt="" width="28" height="28"><span>${name ? html`<b>${role} ${name}</b> · 직접 확인하고 연락드려요` : '대표가 직접 차량 정보를 확인하고 연락드려요'}</span>`;
  };
  function phoneBox(kind) {
    if (who) return html`<div class="sq-ver"><span>${I.ok}</span><p><b>${A.mask(who.phone)}</b><small>${kind === 'my' || A.fresh(who) ? '휴대전화 인증 완료' : '신청할 때 인증번호를 다시 보내드려요'}</small></p><button type="button" class="sq-link" data-out>다른 번호</button></div>`;
    if (kind === 's2') return html`<label class="sq-f"><span class="sq-f__l">휴대전화 번호 <small>회원가입 없이 문자 인증으로 신청</small></span><span class="sq-in"><input name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="13" placeholder="010-0000-0000" value="${phone}"></span></label>`;
    const w = Math.ceil(A.smsWait() / 1000);
    return html`<div class="sq-phone"><label class="sq-f"><span class="sq-f__l">휴대전화 번호</span><span class="sq-in sq-in--btn"><input name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="13" placeholder="010-0000-0000" value="${phone}"><button type="button" class="sq-mini" data-send ${w ? raw('disabled') : ''}>${conf ? '다시 받기' : '인증번호 받기'}</button></span></label>
      ${conf ? html`<label class="sq-f"><span class="sq-f__l">인증번호 <small class="sq-timer" data-timer>${w ? `${w}초 후 다시 받기` : ''}</small></span><span class="sq-in sq-in--btn"><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6자리"><button type="button" class="sq-mini sq-mini--on" data-verify>확인</button></span></label>` : ''}
      <p class="sq-hint">접수한 번호로 인증하면 내 견적만 보여요.</p></div>`;
  }
  const s2 = () => {
    const L = SELL_MODELS.find(x => x[0] === st.car.model)?.[1];
    return shell(2, html`<header class="sq-hd"><small>STEP 02</small><h1>내 차 견적 받기</h1><p class="sq-trust">${trustIn()}</p></header>
      <div class="sq-car2">${L ? html`<img src="${IMG(L)}" alt="" width="480" height="360">` : ''}<p><b>${st.car.model}</b><small>${[st.car.year && `${st.car.year}년식`, st.car.trim !== UNKNOWN && st.car.trim, kmText(st.car.km)].filter(Boolean).join(' · ')}</small></p><button type="button" class="sq-link" data-go="s1">수정</button></div>
      <fieldset class="sq-g"><legend>판매 목적</legend><div class="sq-grid sq-purp" style="--n:3">${Object.entries(PLABEL).map(([k, t]) => html`<button type="button" class="sq-c sq-c--icon" data-k="purpose" data-v="${k}" aria-pressed="${st.purpose === k ? 'true' : 'false'}">${I[k]}<span>${t}</span></button>`)}</div>
        ${st.purpose === 'switch' ? html`<div class="sq-grid sq-want" style="--n:4" aria-label="희망 모델(선택)">${SELL_MODELS.map(([v, l]) => chip('want', v, st.want.includes(v), `→ ${l}`))}</div>${wantCar ? html`<p class="sq-hint">보던 차량: ${wantCar.name}</p>` : ''}` : ''}</fieldset>
      <fieldset class="sq-g"><legend>판매 희망 시기 <small>선택</small></legend><div class="sq-grid" style="--n:4">${TIMING.map(x => chip('timing', x, st.timing === x))}</div></fieldset>
      <div class="sq-g" id="sqph">${phoneBox('s2')}</div>
      <div class="sq-agree">
        <div class="sq-ag"><label><input type="checkbox" name="consent" ${st.consent ? raw('checked') : ''}><span>개인정보 수집·이용 동의 <small>필수</small></span></label><button type="button" class="sq-link" data-sheet="privacy">보기</button></div>
        <div class="sq-ag"><label><input type="checkbox" name="ad" ${st.ad ? raw('checked') : ''}><span>광고성 정보 수신 동의 <small>선택</small></span></label><button type="button" class="sq-link" data-sheet="ad">보기</button></div>
        <p class="sq-fine">문자 인증은 Google Firebase·reCAPTCHA로 처리돼요 <button type="button" class="sq-link" data-sheet="privacy">자세히</button></p></div>`,
      html`<div class="sq-cta--2"><button type="button" class="sq-btn sq-btn--line" data-go="s1">${I.back}<span>이전</span></button><button type="submit" form="sqf" class="sq-btn sq-btn--red" data-submit>${CTA[st.purpose] || CTA.sell}</button></div>`);
  };

  /* ---------- 바텀시트: 상세 정보·약관·인증번호 ---------- */
  const TERMS = {
    privacy: ['개인정보 수집·이용 동의(필수)', () => html`<dl class="sq-terms"><div><dt>수집 항목</dt><dd>휴대전화 번호, 차량 정보·사진, 인증·동의 시각</dd></div><div><dt>이용 목적</dt><dd>차량 매입 견적, 차량 교체·구매 상담 안내</dd></div><div><dt>보유 기간</dt><dd>${CONSENT.keep}</dd></div></dl>
      <p>${CONSENT.deny}</p><p>휴대전화 인증은 Google Firebase 인증으로 처리됩니다. 인증 문자 발송을 위해 휴대전화 번호가 Google에 전달되며, 악용을 막기 위해 reCAPTCHA를 씁니다. <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Google 개인정보처리방침</a> · <a href="https://policies.google.com/terms" target="_blank" rel="noopener">서비스 약관</a></p>
      <p><a href="${to('privacy/')}">PARTNERS 개인정보 처리방침</a></p>`],
    ad: ['광고성 정보 수신 동의(선택)', () => html`<dl class="sq-terms"><div><dt>내용</dt><dd>새 매물, 매입 우대, 이벤트 소식</dd></div><div><dt>방법</dt><dd>문자·휴대폰 알림</dd></div><div><dt>보유 기간</dt><dd>동의 철회 시까지</dd></div></dl><p>선택 항목입니다. 동의하지 않아도 견적 신청은 그대로 됩니다. 언제든 대표에게 말씀하시면 철회할 수 있어요.</p>`],
  };
  const sheetHtml = (kind, title, body, foot = '') => html`<div class="sf-sh" data-sh="${kind}"><div class="sf-sh__bg" data-shx></div><div class="sf-sh__p" role="dialog" aria-modal="true" aria-label="${title}">
    <header class="sf-sh__hd"><b>${title}</b><button type="button" class="sf-x" data-shx aria-label="닫기">${I.close}</button></header><div class="sf-sh__in">${body}</div>${foot ? html`<footer class="sf-sh__ft">${foot}</footer>` : ''}</div></div>`;
  const sheetBox = () => $('#sqsheet', root);
  function openSheet(kind) {
    const b = sheetBox(); if (!b) return;
    if (kind === 'more') set(b, sheetHtml('more', '상세 정보 추가', html`<p class="sq-hint">선택 사항이에요. 아는 것만 골라 주세요.</p><div id="sqmore" data-bare="1">${groupsHtml(st)}</div>`, html`<button type="button" class="sq-btn sq-btn--red" data-shx>완료</button>`));
    else if (TERMS[kind]) set(b, sheetHtml(kind, TERMS[kind][0], TERMS[kind][1]()));
    $('.sf-sh__p', b)?.focus?.(); armSheet();
  }
  // 휴대폰 뒤로 버튼으로도 시트만 닫힌다
  let shRel = null;
  const armSheet = () => { shRel ??= onBack(() => { shRel = null; const was = $('.sf-sh', root)?.dataset.sh; closeSheet(); if (was === 'more') draw(false); }); };
  const closeSheet = () => { const b = sheetBox(); if (b) set(b, ''); shRel?.(); shRel = null; };
  const fmtLocal = p => telFmt(A.local(p));
  function openCode() {
    const b = sheetBox(); if (!b || !conf) return;
    set(b, sheetHtml('code', '인증번호 입력', html`<p class="sq-sent"><b>${fmtLocal(conf.phone)}</b>로 보낸 6자리를 입력해 주세요 <button type="button" class="sq-link" data-edit>번호 수정</button></p>
      <label class="sq-otp"><input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" aria-label="인증번호 6자리"><span aria-hidden="true">${[0, 1, 2, 3, 4, 5].map(() => html`<i></i>`)}</span></label>
      <p class="sq-otp__meta"><span data-timer></span><button type="button" class="sq-link" data-resend>인증번호 다시 받기</button></p><p class="sq-err" role="alert"></p>`,
      html`<button type="button" class="sq-btn sq-btn--red" data-verify disabled>인증하고 신청 완료</button>`));
    paintOtp(); timer(); armSheet(); setTimeout(() => $('[name=code]', b)?.focus(), 60);
  }
  const paintOtp = () => { const i = $('.sq-otp input', root); if (!i) return; const v = i.value; root.querySelectorAll('.sq-otp i').forEach((x, k) => { x.textContent = v[k] || ''; x.classList.toggle('is-cur', k === Math.min(v.length, 5) && document.activeElement === i); }); const b = $('[data-verify]', root); if (b && !checking) b.disabled = v.length !== 6; };

  /* ---------- 접수 완료(방문예약 완료 A안) ---------- */
  const STEPS = [['접수 완료', '<path d="M5 12.5l4.5 4.5L19 7.5"/>'], ['대표 확인', '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'], ['견적 제안', '<path d="M4 7h16v10H4z"/><circle cx="12" cy="12" r="2.5"/>']];
  const icon = d => raw(`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`);
  const row = (href, i, t, attr = '') => html`<a class="vd-ask" href="${href}" ${attr}><span>${i}</span><b>${t}</b>${I.next}</a>`;
  const ask = () => c.kakao ? row(c.kakao, I.talk, '대표에게 문의', raw('target="_blank" rel="noopener"')) : c.tel ? row(c.tel, I.talk, '대표에게 문의') : '';
  function doneView(d) {
    const L = SELL_MODELS.find(x => x[0] === d.car.model)?.[1];
    return html`<section class="sq sq-done"><div class="visit-done" role="status">
      <div class="vd-head"><svg class="vd-check" viewBox="0 0 56 56" width="56" height="56" aria-hidden="true"><circle cx="28" cy="28" r="26.5"/><circle cx="28" cy="28" r="21"/><path d="M19 28.5l6 6 12-13"/></svg>
        <p class="vd-eyebrow">REQUEST RECEIVED</p><h1 tabindex="-1">견적 신청 완료</h1><p class="vd-sub">대표가 차량 정보를 직접 확인한 후 연락드릴게요.</p></div>
      <div class="vd-card">${L ? html`<div class="vd-photo sq-done__img"><img src="${IMG(L)}" alt=""></div>` : ''}<div class="vd-info"><b class="vd-model">${d.car.model}</b><small>${[d.car.trim !== UNKNOWN && d.car.trim, `${d.car.year}년식`, kmText(d.car.km)].filter(Boolean).join(' · ')}</small><hr>
        <p class="vd-when"><small>판매 목적</small><b>${PLABEL[d.purpose] || PURPOSE[d.purpose]}</b></p><p class="vd-state"><i></i>${CUSTOMER_STATUS[d.status] || '접수 완료'} <small>· 실차 확인 전 가격은 확정되지 않아요</small></p></div></div>
      <ol class="vd-steps" aria-label="진행 단계">${STEPS.map(([t, p], i) => html`<li class="${i === 0 ? 'is-on' : ''}"><span>${icon(p)}</span><small>${t}</small></li>`)}</ol>
      ${d.failed ? html`<p class="sq-warn">사진 ${d.failed}장은 보내지 못했습니다. 아래에서 다시 올려 주세요.</p>` : ''}
      <div class="sq-acts">${d.purpose === 'switch' ? html`<a class="sq-btn sq-btn--red" href="${to('cars/')}">매물 둘러보기</a>` : html`<div class="sq-acts2"><a class="sq-btn sq-btn--line" href="${to('')}">홈으로</a><a class="sq-btn sq-btn--line" href="${to('cars/')}">매물조회</a></div>`}${row(`#add/${d.id}`, I.add, '사진·증빙·상세 정보 추가')}${row('#my', I.search, '내 견적 조회')}${ask()}</div>
    </div></section>`;
  }

  /* ---------- 내 견적 조회 ---------- */
  const price = (q2) => html`<div class="sq-price">
    ${q2.final != null ? html`<p class="is-final"><small>최종 매입가 <em>실차 확인 후 확정</em></small><b>${num(q2.final)}<i>만원</i></b></p>` : ''}
    ${q2.offer != null ? html`<p class="${q2.final != null ? 'is-sub' : ''}"><small>대표 제안 가격 <em>실차 확인 전</em></small><b>${num(q2.offer)}<i>만원</i></b>${q2.validUntil ? html`<span>${dstr(q2.validUntil)}까지 유효</span>` : ''}</p>` : ''}
    ${q2.offer == null && q2.final == null ? html`<p class="is-wait"><small>견적</small><b class="sq-wait">대표가 확인하고 있어요</b></p>` : ''}</div>`;
  function myView() {
    // 인증 전: 한 화면(하단 메뉴 위). 제목 → 차(남는 높이) → 볼 수 있는 것 → 번호 인증 → 새로 견적 받기
    if (!who) return html`<section class="sq sq-my sq-my--in"><header class="sq-hd"><small>MY QUOTE</small><h1>내 견적 조회</h1></header>
      ${hero()}
      <ul class="sq-points">${[['진행 상황', I.search], ['대표 제안가', I.shield], ['추가 정보 제출', I.add]].map(([t, i]) => html`<li>${i}<span>${t}</span></li>`)}</ul>
      <div id="sqph">${phoneBox('my')}</div><p class="sq-err" role="alert"></p>
      <a class="sq-text" href="#s1">새로 견적 받기${I.next}</a></section>`;
    if (!quotes) { loadQuotes(); return html`<section class="sq sq-step sq-my"><header class="sq-hd"><small>MY QUOTE</small><h1>내 견적 조회</h1></header><p class="sq-hint">불러오는 중…</p></section>`; }
    return html`<section class="sq sq-step sq-my"><header class="sq-hd"><small>MY QUOTE</small><h1>내 견적 조회</h1><p class="sq-who">${A.mask(who.phone)} <button type="button" class="sq-link" data-out>다른 번호</button></p></header>
      ${quotes.length ? html`<ul class="sq-list">${quotes.map(x => {
        const n = x.nMore || 0, req = x.reqAt?.seconds && Date.now() - x.reqAt.seconds * 1000 < 864e5;
        return html`<li class="sq-qt"><div class="sq-qt__hd"><p><b>${x.car.model}</b><small>${[x.car.trim !== UNKNOWN && x.car.trim, `${x.car.year}년식`, kmText(x.car.km)].filter(Boolean).join(' · ')}</small></p><span class="sq-st sq-st--${x.status}">${CUSTOMER_STATUS[x.status] || '접수 완료'}</span></div>
          <p class="sq-qt__m">${ymd(x.createdAt)} 접수 · ${PURPOSE[x.purpose] || ''}${n ? ` · 상세 ${n}개` : ''}${x.photos ? ` · 사진 ${x.photos}장` : ''}</p>
          ${price(x)}${x.msg ? html`<p class="sq-msg"><small>대표 안내</small>${x.msg}</p>` : ''}
          <div class="sq-qt__acts">${x.status !== 'done' ? html`<a class="sq-mini" href="#add/${x.id}">추가 정보 제출</a><button type="button" class="sq-mini" data-rq="${x.id}" ${req ? raw('disabled') : ''}>${req ? '재견적 요청됨' : '재견적 요청'}</button>` : ''}${c.kakao || c.tel ? html`<a class="sq-mini" href="${c.kakao || c.tel}" ${c.kakao ? raw('target="_blank" rel="noopener"') : ''}>대표 문의</a>` : ''}</div></li>`;
      })}</ul>` : html`<p class="sq-empty">이 번호로 접수한 견적이 없어요.</p>`}
      <div class="sq-cta"><a class="sq-btn sq-btn--line" href="#s1">다른 차량 견적 받기</a></div></section>`;
  }
  async function loadQuotes() {
    try { quotes = await A.myQuotes(); } catch (e) { console.error(e); quotes = []; toast('견적을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.', 'bad'); }
    if (['my', 'add'].includes(view())) draw();
  }

  /* ---------- 추가 정보 제출 ---------- */
  function addView(id) {
    if (!who) return myView();
    if (!quotes) { loadQuotes(); return html`<section class="sq sq-step"><p class="sq-hint">불러오는 중…</p></section>`; }
    const x = quotes.find(y => y.id === id);
    if (!x) return html`<section class="sq sq-step"><p class="sq-empty">견적을 찾지 못했어요.</p><div class="sq-cta"><a class="sq-btn sq-btn--line" href="#my">내 견적 조회</a></div></section>`;
    if (st.addFor?.id !== id) { st.addFor = { id, photos: x.photos || 0, car: x.car, more: { ...(x.more || {}) }, open: '', detail: true }; pics = []; }
    const s = st.addFor;
    return html`<form class="sq sq-step" novalidate data-step="add"><header class="sq-hd"><small>ADD INFO</small><h1>추가 정보 제출</h1></header>
      <p class="sq-sum sq-sum--static"><span>${carLine(x.car)}</span></p>
      ${s.photos ? html`<p class="sq-hint">이미 보낸 사진 ${s.photos}장 · 관리자만 볼 수 있게 비공개로 저장돼요</p>` : html`<p class="sq-hint">사진·증빙은 관리자만 볼 수 있게 비공개로 저장돼요</p>`}
      <div id="sqmore">${detailHtml(s)}</div><p class="sq-err" role="alert"></p>
      <div class="sq-cta sq-cta--2"><a class="sq-btn sq-btn--line" href="#my">${I.back}<span>취소</span></a><button type="submit" class="sq-btn sq-btn--red">보내기</button></div></form>`;
  }

  /* ---------- 그리기 ---------- */
  let last = null, prev = '';
  function draw(focus) {
    const v = view(), id = location.hash.split('/')[1];
    if (v === 's2' && !(st.car.model && st.car.year && st.car.trim && st.car.km)) return go('s1');
    // 같은 단계를 다시 그릴 때 본문 스크롤 위치를 지킨다
    const sy = $('.sf-body', root)?.scrollTop || 0;
    set(root, v === 's1' ? s1() : v === 's2' ? s2() : v === 'my' ? myView() : v === 'add' ? addView(id) : v === 'done' && last ? doneView(last) : entry());
    pickSelects(root);
    document.body.dataset.sq = ['s1', 's2', 'my', 'add', 'done'].includes(v) ? v : 'entry';
    setNavBack(['my', 'add', 'done'].includes(v) ? sellBack : null);
    const sf = $('.sf', root);
    if (sf) { if (prev !== v && prev && ['s1', 's2'].includes(prev)) sf.classList.add(v === 's2' ? 'sf--fwd' : 'sf--back'); if (prev === v) $('.sf-body', root).scrollTop = sy; }
    if (focus !== false && prev !== v) scrollTo(0, 0);
    if (v === 'done') $('h1', root)?.focus();
    if (v === 'my' && !who) light();
    if (v === 'entry' || !['s1', 's2', 'my', 'add', 'done'].includes(v)) { light(); trackOnce('cta', 'sell_view', { page: 'sell_view' }); }
    if (v === 's1') trackOnce('cta', 'sell_s1', { page: 'sell_s1' });
    prev = v;
  }
  // 키보드가 올라오면 보이는 높이에 맞춘다(입력창·버튼이 가려지지 않게)
  const vv = window.visualViewport;
  if (vv) { const fit = () => { const r = document.documentElement.style; r.setProperty('--sfh', `${vv.height}px`); r.setProperty('--sft', `${vv.offsetTop}px`); }; vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit(); }
  // 상세 영역만 다시 그린다(스크롤 위치 유지)
  const cur = () => view() === 'add' ? st.addFor : st;
  const redrawMore = () => { const b = $('#sqmore', root); if (b) set(b, b.dataset.bare ? groupsHtml(cur()) : detailHtml(cur())); };
  // 시트가 열려 있으면 시트 안에 알린다
  const errEl = () => $('#sqsheet .sq-err', root) || $('.sq-err', root);
  const err = t => { const e = errEl(); if (e) e.textContent = t || ''; };

  root.addEventListener('toggle', e => {
    const d = e.target; if (!(d instanceof HTMLDetailsElement)) return; const s = cur(); if (!s) return;
    if (d.classList.contains('sq-more')) { s.detail = d.open; save(); }
    else if (d.classList.contains('sq-gp')) { if (d.open) { s.open = d.dataset.g; root.querySelectorAll('.sq-gp[open]').forEach(x => x !== d && (x.open = false)); } else if (s.open === d.dataset.g) s.open = ''; save(); }
  }, true);

  root.addEventListener('click', async e => {
    const t = e.target;
    if (t.closest('[data-shx]')) { const was = $('.sf-sh', root)?.dataset.sh; closeSheet(); if (was === 'more') draw(false); return; }
    const sh = t.closest('[data-sheet]'); if (sh) return openSheet(sh.dataset.sheet);
    if (t.closest('[data-close]')) { closeSheet(); return go(''); }
    if (t.closest('[data-edit]')) { closeSheet(); return $('[name=phone]', root)?.focus(); }
    if (t.closest('[data-resend]')) return resend();
    if (t.closest('[data-retry]')) return finish();
    const mc = t.closest('[data-mcar]'); if (mc) { const x = member[+mc.dataset.mcar]; Object.assign(st.car, x.car); st.more = prune(st.more, st.car.model, st.car.year); st.member = true; save(); return draw(false); }
    const ch = t.closest('[data-k]');
    if (ch) {
      const { k, v } = ch.dataset, s = cur();
      if (['model', 'year', 'trim', 'km'].includes(k)) {
        if (view() === 'add') return;
        const was = st.car[k]; st.car[k] = was === v && k !== 'model' ? '' : v;
        if (k === 'model' && was !== v) { st.car.year = ''; st.car.trim = ''; }
        if (k === 'year' && st.car.trim && !trimsFor(st.car.model, st.car.year).includes(st.car.trim)) st.car.trim = '';
        st.more = prune(st.more, st.car.model, st.car.year); save(); trackOnce('form', 'sell', { page: 'sell' });
        draw(false); $(`[data-req="${k}"]`, root)?.classList.remove('is-miss'); return;
      }
      if (k === 'purpose') { st.purpose = v; st.purposeSet = true; save(); return draw(false); }
      if (k === 'want') { st.want = st.want.includes(v) ? st.want.filter(x => x !== v) : [...st.want, v]; save(); return draw(false); }
      if (k === 'timing') { st.timing = st.timing === v ? '' : v; save(); return draw(false); }
      // 상세: 같은 값을 다시 누르면 지운다(미입력 허용)
      const f = GROUPS.flatMap(g => g[2]).find(x => x.k === k); if (!f) return;
      if (f.t === 'many') {
        let a = Array.isArray(s.more[k]) ? [...s.more[k]] : [];
        a = a.includes(v) ? a.filter(x => x !== v) : (f.solo?.includes(v) ? [v] : [...a.filter(x => !f.solo?.includes(x)), v]);
        if (a.length) s.more[k] = a; else delete s.more[k];
      } else if (s.more[k] === v) delete s.more[k]; else s.more[k] = v;
      save(); return redrawMore();
    }
    const g = t.closest('[data-go]');
    if (g) {
      if (g.dataset.go === 's2') {
        const miss = ['model', 'year', 'trim', 'km'].filter(k => !st.car[k]);
        root.querySelectorAll('[data-req]').forEach(x => x.classList.toggle('is-miss', miss.includes(x.dataset.req)));
        if (miss.length) { err(`${miss.map(k => ({ model: '모델', year: '연식', trim: '트림', km: '주행거리' }[k])).join(', ')}을(를) 골라 주세요.`); return $(`[data-req="${miss[0]}"]`, root)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        ev('s1_done', st.car.model);
      }
      return go(g.dataset.go);
    }
    const rm = t.closest('[data-rm]'); if (rm) { e.preventDefault(); URL.revokeObjectURL(pics[+rm.dataset.rm]?.url); pics.splice(+rm.dataset.rm, 1); return redrawMore(); }
    if (t.closest('[data-out]')) { await A.signOut().catch(() => {}); who = null; quotes = null; conf = null; phone = ''; return draw(false); }
    if (t.closest('[data-send]')) return send(t.closest('[data-send]'));
    if (t.closest('[data-verify]')) return verify();
    const rq = t.closest('[data-rq]');
    if (rq) {
      rq.disabled = true;
      try { await A.update(rq.dataset.rq, { reqAt: true }); const x = quotes.find(y => y.id === rq.dataset.rq); if (x) x.reqAt = { seconds: Date.now() / 1000 }; toast('재견적을 요청했습니다. 대표가 확인 후 연락드립니다.'); draw(false); }
      catch (x) { console.error(x); rq.disabled = false; toast('요청하지 못했습니다. 잠시 후 다시 시도해 주세요.', 'bad'); }
    }
  });
  root.addEventListener('input', e => {
    const t = e.target, k = t.dataset.in;
    if (t.name === 'phone') { phone = telFmt(t.value); t.value = phone; return; }
    if (t.name === 'code') { t.value = t.value.replace(/\D/g, '').slice(0, 6); paintOtp(); if (t.value.length === 6) verify(); return; }
    if (!k) return;
    const s = cur(), f = GROUPS.flatMap(g => g[2]).find(x => x.k === k);
    let v = t.value; if (f?.t === 'num') { v = v.replace(/\D/g, ''); if (f.u === '%' && +v > 100) v = '100'; t.value = v; }
    if (v.trim()) s.more[k] = v; else delete s.more[k];
    save();
    // 입력 개수만 고친다(다시 그리면 입력 중 키보드가 닫힌다)
    const n = countMore(s.more), b = $('.sq-cnt', root); if (b) { b.hidden = !n; b.textContent = `${n}개 입력`; }
    const gp = t.closest('.sq-gp'), g = gp && GROUPS.find(x => x[0] === gp.dataset.g); if (g) { const m = groupCount(g, s.more); $('summary small', gp).textContent = m ? `${m}개 입력` : g[2].map(x => x.l).join(' · '); }
  });
  root.addEventListener('focusin', e => { if (e.target.name === 'code') paintOtp(); });
  root.addEventListener('focusout', e => { if (e.target.name === 'code') setTimeout(paintOtp); });
  root.addEventListener('change', async e => {
    const t = e.target;
    if (t.name === 'year' || t.name === 'trim') {
      st.car[t.name] = t.value;
      if (t.name === 'year' && st.car.trim && !trimsFor(st.car.model, st.car.year).includes(st.car.trim)) st.car.trim = '';
      st.more = prune(st.more, st.car.model, st.car.year); save(); trackOnce('form', 'sell', { page: 'sell' }); draw(false);
      // 연식을 고르면 트림 선택을 바로 이어서 연다(행동 순서대로)
      if (t.name === 'year' && st.car.year && !st.car.trim) openPick($('select[name=trim]', root));
      return;
    }
    if (t.name === 'consent') { st.consent = t.checked; save(); if (t.checked) err(''); }
    if (t.name === 'ad') { st.ad = t.checked; save(); }
    if (t.dataset.pics !== undefined) {
      for (const x of [...t.files].slice(0, picMax() - pics.length)) { try { const b = await shrink(x); pics.push({ blob: b, url: URL.createObjectURL(b) }); } catch { toast('열 수 없는 사진 형식입니다. JPG로 올려 주세요.', 'bad'); } }
      redrawMore();
    }
  });

  /* ---------- 휴대전화 인증 ---------- */
  let tick = 0;
  const timer = () => {
    clearInterval(tick);
    const paint = () => { const w = Math.ceil(A.smsWait() / 1000), el = $('[data-timer]', root), b = $('[data-send]', root), r = $('[data-resend]', root);
      if (el) el.textContent = w ? `${Math.floor(w / 60)}:${String(w % 60).padStart(2, '0')} 후 다시 받을 수 있어요` : ''; if (b) b.disabled = !!w; if (r) r.disabled = !!w; if (!w) clearInterval(tick); };
    paint(); tick = setInterval(paint, 1000);
  };
  // 내 견적 조회: 기존처럼 번호 옆 '인증번호 받기'
  async function send(b) {
    err(''); const p = $('[name=phone]', root)?.value || '';
    if (!A.e164(p)) return err('휴대전화 번호를 확인해 주세요.');
    b.disabled = true; b.textContent = '보내는 중';
    try { conf = await A.sendCode(p); conf.phone = A.e164(p); set($('#sqph', root), phoneBox(view())); timer(); $('[name=code]', root)?.focus(); toast('인증번호를 보냈습니다'); }
    catch (x) { console.error(x); b.disabled = false; b.textContent = conf ? '다시 받기' : '인증번호 받기'; setupFail(x); }
  }
  // 인증 서비스가 준비되지 않았거나 여러 번 실패하면 전화·카카오톡 상담을 안내한다(가짜 완료 금지)
  function setupFail(x) {
    err(A.authText(x));
    if ((A.isSetup(x) || fails >= 3) && (c.tel || c.kakao)) alt();
  }
  const alt = () => { const e = errEl(); if (!e || e.nextElementSibling?.classList.contains('sq-alt')) return; e.insertAdjacentHTML('afterend', String(html`<div class="sq-alt">${c.tel ? html`<a class="sq-mini" href="${c.tel}">전화 상담</a>` : ''}${c.kakao ? html`<a class="sq-mini" href="${c.kakao}" target="_blank" rel="noopener">카카오톡 상담</a>` : ''}</div>`)); };
  let checking = false, busy = false, fails = 0;
  const ctaBtn = () => $('[data-submit]', root);
  const lock = (on, t) => { busy = on; const b = ctaBtn(); if (b) { b.disabled = on; b.textContent = on ? t : (CTA[st.purpose] || CTA.sell); } };
  async function verify() {
    const i = $('[name=code]', root); if (!conf || !i || checking) return;
    if (i.value.length !== 6) return err('인증번호 6자리를 입력해 주세요.');
    const vb = $('[data-verify]', root); checking = true; err(''); if (vb) { vb.disabled = true; vb.textContent = '확인 중'; }
    try { who = await conf.confirm(i.value); conf = null; clearInterval(tick); quotes = null; fails = 0; ev('code_ok'); }
    catch (x) {
      console.error(x); fails++; ev('auth_err', x.code || 'unknown'); setupFail(x);
      i.value = ''; checking = false; paintOtp(); i.focus(); if (vb) vb.textContent = view() === 's2' ? '인증하고 신청 완료' : '확인';
      if (x.code === 'sell/tries' || x.code === 'auth/code-expired') conf = null;
      return;
    }
    checking = false;
    if (view() === 's2') return finish();
    draw(false); toast('인증했습니다');
  }

  /* ---------- 신청: 확인 → (최근 인증이 없으면) 문자 발송 → 인증 시트 → 인증 성공 즉시 저장 ---------- */
  root.addEventListener('submit', async e => {
    e.preventDefault(); err('');
    if (e.target.dataset.step === 'add') return sendMore(e.target);
    if (busy || checking) return;
    if (!st.consent) { err('개인정보 수집·이용에 동의해 주세요.'); return $('[name=consent]', root)?.focus(); }
    if (who && A.fresh(who)) { ev('s2_done', st.purpose); return finish(); }
    const p = who ? A.local(who.phone) : phone;
    if (!A.e164(p)) { err('휴대전화 번호를 확인해 주세요.'); return $('[name=phone]', root)?.focus(); }
    ev('s2_done', st.purpose);
    // 같은 번호로 보낸 인증번호가 아직 있으면(재발송 대기 중) 새로 보내지 않고 시트만 연다
    if (conf && conf.phone === A.e164(p)) return openCode();
    await sms(p);
  });
  async function sms(p) {
    lock(true, '인증번호 보내는 중'); err('');
    try { conf = await A.sendCode(p); conf.phone = A.e164(p); ev('code'); lock(false); openCode(); }
    catch (x) { console.error(x); lock(false); ev('auth_err', x.code || 'unknown'); if (x.code === 'auth/too-many-requests' || x.code === 'sell/wait') fails = Math.max(fails, 1); setupFail(x); }
  }
  async function resend() {
    if (!conf?.phone || A.smsWait()) return;
    const p = A.local(conf.phone);
    try { const r = $('[data-resend]', root); if (r) r.disabled = true; conf = await A.sendCode(p); conf.phone = A.e164(p); ev('code', 'resend'); timer(); const i = $('[name=code]', root); if (i) { i.value = ''; paintOtp(); i.focus(); } err(''); toast('인증번호를 다시 보냈습니다'); }
    catch (x) { console.error(x); ev('auth_err', x.code || 'unknown'); setupFail(x); timer(); }
  }
  // 저장. 인증이 끝난 뒤 저장만 실패하면 문자를 다시 보내지 않고 '다시 신청하기'로 저장만 다시 한다
  async function finish() {
    if (busy) return;
    const car = { ...st.car }, more = prune(st.more, car.model, car.year), n = countMore(more), id = quoteId(who.uid, car.model, car.year);
    const vb = $('[data-verify]', root) || $('[data-retry]', root); lock(true, '신청하는 중'); if (vb) { vb.disabled = true; vb.textContent = '신청하는 중'; }
    const fail = t => { lock(false); err(t); const f = $('#sqsheet .sf-sh__ft', root); if (f) set(f, html`<button type="button" class="sq-btn sq-btn--red" data-retry>다시 신청하기</button>`); };
    try {
      // 같은 번호·같은 차량은 한 번만(서버 규칙도 문서 번호로 막는다)
      const mine = quotes || await A.myQuotes().catch(() => []);
      if (mine.some(x => x.id === id)) { quotes = mine; lock(false); closeSheet(); err('이 차량은 이미 신청되어 있어요. 내 견적 조회에서 정보를 더하거나 재견적을 요청해 주세요.'); return; }
      const want = st.purpose === 'switch' ? st.want : [];
      const quote = { car, more, nMore: n, purpose: st.purpose, want, timing: st.timing || '', ad: !!st.ad, consentVer: CONSENT.ver, member: !!st.member };
      const s2 = (x, max) => String(x || '').slice(0, max);
      const detail = { model: car.model, year: car.year, km: kmText(car.km), kind: { sell: '판매', switch: '교체', price: '가격 확인' }[st.purpose] };
      if (car.trim !== UNKNOWN) detail.trim = car.trim;
      if (st.timing) detail.timing = st.timing;
      if (more.want) detail.price = s2(more.want, 20);
      const opt = [more.ap, more.hw, more.soh && `SOH ${more.soh}%`].filter(Boolean).join(' · '); if (opt) detail.options = s2(opt, 120);
      if (more.acc) detail.accident = s2(more.acc.join(', '), 60);
      if (more.ext || more.int) detail.color = s2([more.ext, more.int && `내장 ${more.int}`].filter(Boolean).join(' / '), 40);
      const sum = [want.length && `희망 모델: ${want.join(', ')}`, n && `상세 ${n}개`, st.member && 'MEMBERS 구매 차량', st.ad && '광고 수신 동의'].filter(Boolean).join(' · '); if (sum) detail.summary = s2(sum, 500);
      const lead = { detail, consent: true, consentVer: CONSENT.ver, sid, src, ad: !!st.ad };
      if (wantCar && st.purpose === 'switch') { quote.vehicleId = lead.vehicleId = wantCar.id; quote.vehicleName = lead.vehicleName = wantCar.name; }
      await A.submit(quote, lead);
      track('lead', { page: 'sell', v: lead.vehicleId });
      // 저장 성공 뒤에 사진을 올린다
      let ok = 0, failed = 0;
      for (const p of pics) { lock(true, `사진 ${ok + failed + 1}/${pics.length}`); try { await A.uploadPhoto(id, ok, p.blob); ok++; } catch (x) { console.error(x); failed++; } }
      if (ok) await A.update(id, { photos: ok }).catch(console.error);
      last = { id, car, purpose: st.purpose, status: 'new', failed };
      st = blank(); pics = []; quotes = null; phone = ''; busy = false; try { localStorage.removeItem(DRAFT); } catch { /* 없음 */ }
      history.replaceState(null, '', '#done'); draw();
    } catch (x) {
      console.error(x); ev('save_err', x.code || 'unknown');
      // 최근 인증이 만료되었으면 다시 인증한다
      if (x.code === 'permission-denied' && !A.fresh(who)) { who = { ...who, authAt: 0 }; lock(false); closeSheet(); return err('인증 시간이 지났어요. 신청 버튼을 다시 눌러 인증해 주세요.'); }
      fail(x.code === 'permission-denied' ? '신청을 저장하지 못했어요. 지금은 온라인 접수를 받지 않거나 이미 신청된 차량일 수 있어요. 전화로 문의해 주세요.' : '신청을 저장하지 못했어요. 인터넷 연결을 확인하고 다시 신청해 주세요.');
      if (x.code === 'permission-denied') alt();
    }
  }
  async function sendMore(f) {
    const s = st.addFor, b = $('[type=submit]', f); if (!s) return;
    b.disabled = true; b.textContent = '보내는 중';
    try {
      const more = prune(s.more, s.car.model, s.car.year);
      let n = s.photos, failed = 0;
      for (const p of pics) { b.textContent = `사진 ${n - s.photos + failed + 1}/${pics.length}`; try { await A.uploadPhoto(s.id, n, p.blob); n++; } catch (x) { console.error(x); failed++; } }
      await A.update(s.id, { more, nMore: countMore(more), photos: n });
      const x = quotes.find(y => y.id === s.id); if (x) Object.assign(x, { more, nMore: countMore(more), photos: n });
      st.addFor = null; pics = [];
      toast(failed ? `보냈습니다. 사진 ${failed}장은 보내지 못했어요.` : '보냈습니다. 대표가 확인 후 연락드립니다.', failed ? 'bad' : '');
      go('my');
    } catch (x) { console.error(x); b.disabled = false; b.textContent = '보내기'; err('보내지 못했습니다. 잠시 후 다시 시도해 주세요.'); }
  }

  // MEMBERS 구매 인증 고객: 관리자가 연결한 구매 차량 정보를 불러온다(이 기기에 인증 회원으로 로그인한 경우만)
  if (M.cached() === 'verified') M.current().then(r => {
    const cars = r.state === 'verified' ? r.doc?.cars || [] : [];
    member = cars.map(x => {
      const model = SELL_MODELS.find(([m]) => String(x.model || x.name || '').includes(m))?.[0]; if (!model) return null;
      const year = String(x.year || '').slice(0, 4), trim = trimsFor(model, year).find(t => t !== UNKNOWN && String(x.trim || x.name || '').includes(t)) || '';
      return { car: { model, year: yearsFor(model).includes(year) ? year : '', trim }, label: `${model}${year ? ` · ${year.slice(2)}년` : ''}` };
    }).filter(Boolean);
    // 한 대뿐이고 아직 고르지 않았으면 바로 채운다
    if (member.length === 1 && !st.car.model) { Object.assign(st.car, member[0].car); st.member = true; save(); }
    if (view() === 's1') draw(false);
  }).catch(() => {});

  if (view() === 'done') history.replaceState(null, '', '#my');
  // 링크로 내 견적 조회에 바로 들어와도 휴대폰 뒤로 버튼이 앱 밖이 아니라 첫 화면으로 가게 한 칸을 둔다
  if (['my', 'add'].includes(view()) && window.parent === window) { const h = location.hash; history.replaceState(null, '', location.pathname + location.search); history.pushState(null, '', h); hops = 1; }
  draw();
}
