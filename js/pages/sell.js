// 내 차 판매: 진입 → STEP 01 차량 정보 → STEP 02 상담 신청(휴대전화 인증) → 접수 완료. 내 견적 조회·추가 정보 제출.
// 고객용 견적은 sellQuotes(본인만 읽기), 관리자 상담은 기존 leads(type sell)에 같은 번호로 함께 쓴다(sellauth.js).
// 예상 가격은 보여주지 않는다. 대표 제안 가격과 실차 확인 후 최종 매입가는 구분해서 보인다.
import { $, html, set, raw, toast, num } from '../core/util.js';
import { leadForm, shrink } from '../core/leadform.js';
import { configured } from '../core/firebase.js';
import * as api from '../core/public-api.js';
import { CONSENT, fullName } from '../core/model.js';
import { contactLinks, shareLink } from '../core/detail.js';
import { to } from '../core/site.js';
import { sid, src, track, trackOnce } from '../core/track.js';
import * as M from '../core/member.js';
import * as A from '../core/sellauth.js';
import { SELL_MODELS, KM, UNKNOWN, GROUPS, yearsFor, trimsFor, prune, countMore, groupCount, visible, PURPOSE, TIMING, CUSTOMER_STATUS, quoteId } from '../core/sellspec.js';

const svg = (d, w = 20) => raw(`<svg viewBox="0 0 24 24" width="${w}" height="${w}" aria-hidden="true">${d}</svg>`);
const I = {
  ok: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16),
  down: svg('<path d="M6 9l6 6 6-6"/>', 18),
  next: svg('<path d="M9 6l6 6-6 6"/>', 18),
  back: svg('<path d="M15 6l-6 6 6 6"/>', 18),
  share: svg('<path d="M12 3v12M7 8l5-5 5 5M5 13v8h14v-8"/>', 18),
  cam: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>', 14),
  // 판매 목적 아이콘
  sell: svg('<path d="M3 12h13M12 7l5 5-5 5"/><path d="M20 5v14"/>', 24),
  switch: svg('<path d="M4 8h14l-3-3M20 16H6l3 3"/>', 24),
  price: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M14.6 9.6c-.5-.9-1.5-1.4-2.6-1.4-1.5 0-2.6.8-2.6 1.9 0 2.6 5.3 1.3 5.3 4 0 1.1-1.2 1.9-2.7 1.9-1.2 0-2.2-.5-2.7-1.4"/>', 24),
  shield: svg('<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M8.8 12l2.2 2.2 4.2-4.4"/>', 18),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>', 18),
  talk: svg('<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/><path d="M20 20a3 3 0 0 1-3 2h-3"/>', 18),
  add: svg('<path d="M12 5v14M5 12h14"/>', 18),
  grid: svg('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>', 18),
};
const IMG = l => to(`assets/lineup/model-${l.toLowerCase()}.webp?v=2`);
const DRAFT = 'sell.draft';
const ymd = t => { const s = t?.seconds ? new Date(t.seconds * 1000) : null; return s ? `${s.getFullYear()}.${s.getMonth() + 1}.${s.getDate()}` : ''; };
const dstr = s => String(s || '').replaceAll('-', '.');
const carLine = (c, more) => [c.model, c.trim && c.trim !== UNKNOWN ? c.trim : '', c.year && `${c.year}년식`, c.km && `${c.km} km`].filter(Boolean).join(' · ') + (more ? ` · 상세 ${more}개` : '');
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

  // 입력 상태. 새로 고침·이전 단계 이동에도 남도록 이 탭에 잠시 둔다(사진은 메모리만)
  const blank = () => ({ car: { model: '', trim: '', year: '', km: '' }, more: {}, purpose: 'sell', want: [], timing: '', ad: false, consent: false, open: '', detail: false });
  let st = blank();
  try { Object.assign(st, JSON.parse(sessionStorage.getItem(DRAFT) || 'null') || {}); } catch { /* 저장본 없음 */ }
  const save = () => { try { const { pics, ...x } = st; sessionStorage.setItem(DRAFT, JSON.stringify(x)); } catch { /* 저장 불가 */ } };
  let pics = [], who = null, conf = null, quotes = null, member = null;
  A.me().then(x => { who = x; if (['s2', 'my'].includes(view())) draw(); }).catch(() => {});

  const view = () => location.hash.replace(/^#/, '').split('/')[0] || 'entry';
  const go = h => { if (location.hash === '#' + h) draw(); else location.hash = h; };
  // 내 견적은 열 때마다 새로 읽는다(대표가 바꾼 상태·가격 반영)
  addEventListener('hashchange', () => { if (view() === 'my') quotes = null; draw(); });

  /* ---------- 진입 ---------- */
  // 차 사진은 HOME 히어로와 같은 이미지(차체 + 헤드라이트 레이어). 비율 그대로, 남는 높이 안에서 가로 최대
  const entry = () => html`<section class="sq sq-entry">
    <div class="sq-hero"><div class="sq-car">
      <picture><source type="image/avif" srcset="${to('assets/hero/hero-car-900.avif')} 900w, ${to('assets/hero/hero-car-1710.avif')} 1710w" sizes="(min-width:600px) 560px, 100vw"><img class="sq-car__body" src="${to('assets/hero/hero-car-900.webp')}" srcset="${to('assets/hero/hero-car-900.webp')} 900w, ${to('assets/hero/hero-car-1710.webp')} 1710w" sizes="(min-width:600px) 560px, 100vw" alt="" width="1710" height="916" fetchpriority="high"></picture>
      <picture><source type="image/avif" srcset="${to('assets/hero/hero-lamps-900.avif')} 900w, ${to('assets/hero/hero-lamps-1710.avif')} 1710w" sizes="(min-width:600px) 560px, 100vw"><img class="sq-car__lamps" src="${to('assets/hero/hero-lamps-900.webp')}" srcset="${to('assets/hero/hero-lamps-900.webp')} 900w, ${to('assets/hero/hero-lamps-1710.webp')} 1710w" sizes="(min-width:600px) 560px, 100vw" alt="" width="1710" height="916"></picture>
      <i class="sq-car__beam sq-car__beam--l"></i><i class="sq-car__beam sq-car__beam--r"></i>
      <button type="button" class="sq-share" data-share aria-label="이 화면 링크 공유">${I.share}</button>
    </div></div>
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
    const { model: m, year: y } = s.car, n = countMore(s.more);
    return html`<details class="sq-more" ${s.detail ? raw('open') : ''}><summary><span><b>상세 정보 추가</b><small>더 정확한 견적을 위해</small></span><em class="sq-cnt" ${n ? '' : raw('hidden')}>${n}개 입력</em>${I.down}</summary>
      <div class="sq-more__in">${GROUPS.map(g => {
        const fs = g[2].filter(f => visible(f, m, y)); if (!fs.length) return '';
        const k = groupCount(g, s.more);
        return html`<details class="sq-gp" data-g="${g[0]}" ${s.open === g[0] ? raw('open') : ''}><summary><b>${g[1]}</b><small>${k ? `${k}개 입력` : g[2].map(f => f.l).join(' · ')}</small>${I.down}</summary><div class="sq-gp__in">${fs.map(f => fieldHtml(f, m, y, s.more))}</div></details>`;
      })}${photos ? html`<details class="sq-gp" data-g="pic" ${s.open === 'pic' ? raw('open') : ''}><summary><b>사진·증빙</b><small>${pics.length ? `${pics.length}장 선택` : '외관·계기판·진단서 등 최대 12장'}</small>${I.down}</summary><div class="sq-gp__in">${picsHtml()}</div></details>` : ''}
      <p class="sq-more__note">모르는 항목은 비워 두세요. 비운 항목을 무사고·정상으로 판단하지 않습니다.</p></div></details>`;
  }
  const picMax = () => 12 - (st.addFor?.photos || 0);
  const picsHtml = () => html`<div class="sq-pics">${pics.map((p, i) => html`<div class="sq-pic"><img src="${p.url}" alt="선택한 사진 ${i + 1}"><button type="button" data-rm="${i}" aria-label="사진 ${i + 1} 지우기">${I.x}</button></div>`)}${pics.length < picMax() ? html`<label class="sq-pic sq-pic--add">${I.cam}<span>사진 추가</span><input type="file" accept="image/*" multiple class="sr" data-pics></label>` : ''}</div>`;

  /* ---------- STEP 01 ---------- */
  const prog = n => html`<div class="sq-prog" role="progressbar" aria-label="진행" aria-valuemin="1" aria-valuemax="2" aria-valuenow="${n}"><i class="is-on"></i><i class="${n > 1 ? 'is-on' : ''}"></i></div>`;
  const s1 = () => {
    const { model: m, year: y, trim, km } = st.car, ys = yearsFor(m), ts = m && y ? trimsFor(m, y) : [];
    return html`<form class="sq sq-step" novalidate data-step="1">${prog(1)}
      <header class="sq-hd"><small>STEP 01</small><h1>내 차량 정보</h1></header>
      ${member?.length ? html`<div class="sq-member"><p><b>MEMBERS</b> 구매 차량 불러오기</p><div class="sq-grid" style="--n:${Math.min(member.length, 2)}">${member.map((x, i) => html`<button type="button" class="sq-c" data-mcar="${i}"><span>${x.label}</span></button>`)}</div></div>` : ''}
      <fieldset class="sq-g" data-req="model"><legend>모델</legend><div class="sq-models">${SELL_MODELS.map(([v, l]) => html`<button type="button" class="sq-m" data-k="model" data-v="${v}" aria-pressed="${m === v ? 'true' : 'false'}" aria-label="${v}"><img src="${IMG(l)}" alt="" width="480" height="360" loading="lazy"><b>${l}</b></button>`)}</div></fieldset>
      <fieldset class="sq-g" data-req="year"><legend>연식</legend>${m ? html`<div class="sq-grid" style="--n:5">${ys.map(x => chip('year', x, y === x, `${x.slice(2)}년`))}</div>` : html`<p class="sq-hint">모델을 먼저 골라 주세요</p>`}</fieldset>
      <fieldset class="sq-g" data-req="trim"><legend>트림</legend>${ts.length ? html`<div class="sq-grid" style="--n:${ts.length <= 3 ? ts.length : ts.length === 4 ? 2 : 3}">${ts.map(x => chip('trim', x, trim === x))}</div>` : html`<p class="sq-hint">연식을 고르면 맞는 트림만 보여요</p>`}</fieldset>
      <fieldset class="sq-g" data-req="km"><legend>주행거리</legend><div class="sq-grid" style="--n:5">${KM.map(x => chip('km', x, km === x))}</div></fieldset>
      <div id="sqmore">${detailHtml(st)}</div>
      <p class="sq-err" role="alert"></p>
      <div class="sq-cta"><button type="button" class="sq-btn sq-btn--red" data-go="s2">다음</button></div>
    </form>`;
  };

  /* ---------- STEP 02 ---------- */
  function phoneBox(kind) {
    if (who) return html`<div class="sq-ver"><span>${I.ok}</span><p><b>${A.mask(who.phone)}</b><small>휴대전화 인증 완료</small></p><button type="button" class="sq-link" data-out>다른 번호</button></div>`;
    const w = Math.ceil(A.smsWait() / 1000);
    return html`<div class="sq-phone"><label class="sq-f"><span class="sq-f__l">휴대전화 번호</span><span class="sq-in sq-in--btn"><input name="phone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="13" placeholder="010-0000-0000" value="${st.phone || ''}"><button type="button" class="sq-mini" data-send ${w ? raw('disabled') : ''}>${conf ? '다시 받기' : '인증번호 받기'}</button></span></label>
      ${conf ? html`<label class="sq-f"><span class="sq-f__l">인증번호 <small class="sq-timer" data-timer>${w ? `${w}초 후 다시 받기` : ''}</small></span><span class="sq-in sq-in--btn"><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6자리"><button type="button" class="sq-mini sq-mini--on" data-verify>확인</button></span></label>` : ''}
      <p class="sq-hint">${kind === 'my' ? '접수한 번호로 인증하면 내 견적만 보여요.' : '회원가입 없이 문자 인증만 하면 됩니다.'}</p></div>`;
  }
  const s2 = () => {
    const n = countMore(st.more);
    return html`<form class="sq sq-step" novalidate data-step="2">${prog(2)}
      <header class="sq-hd"><small>STEP 02</small><h1>상담 신청</h1></header>
      <button type="button" class="sq-sum" data-go="s1"><span>${carLine(st.car, n)}</span><em>수정</em></button>
      <fieldset class="sq-g"><legend>판매 목적</legend><div class="sq-grid sq-purp" style="--n:3">${Object.entries(PURPOSE).map(([k, t]) => html`<button type="button" class="sq-c sq-c--icon" data-k="purpose" data-v="${k}" aria-pressed="${st.purpose === k ? 'true' : 'false'}">${I[k]}<span>${t}</span></button>`)}</div>
        ${st.purpose === 'switch' ? html`<div class="sq-f"><p class="sq-f__l">희망 모델 <small>선택 · 여러 개</small></p><div class="sq-grid" style="--n:4">${SELL_MODELS.map(([v]) => chip('want', v, st.want.includes(v), v.replace('Model ', 'Model ')))}</div>${wantCar ? html`<p class="sq-hint">보던 차량: ${wantCar.name}</p>` : ''}</div>` : ''}</fieldset>
      <fieldset class="sq-g"><legend>판매 희망 시기 <small>선택</small></legend><div class="sq-grid" style="--n:4">${TIMING.map(x => chip('timing', x, st.timing === x))}</div></fieldset>
      <fieldset class="sq-g"><legend>휴대전화 인증</legend><div id="sqph">${phoneBox()}</div></fieldset>
      <div class="sq-agree"><label><input type="checkbox" name="consent" ${st.consent ? raw('checked') : ''}><span>개인정보 수집·이용 동의 <small>필수</small></span></label>
        <details><summary>내용 보기</summary><dl><div><dt>수집 항목</dt><dd>휴대전화 번호, 차량 정보·사진</dd></div><div><dt>이용 목적</dt><dd>차량 매입 견적과 상담 안내</dd></div><div><dt>보유 기간</dt><dd>${CONSENT.keep}</dd></div></dl><p>${CONSENT.deny}</p></details>
        <label><input type="checkbox" name="ad" ${st.ad ? raw('checked') : ''}><span>광고성 정보 수신 동의 <small>선택</small></span></label></div>
      <p class="sq-err" role="alert"></p>
      <div class="sq-cta sq-cta--2"><button type="button" class="sq-btn sq-btn--line" data-go="s1">${I.back}<span>이전</span></button><button type="submit" class="sq-btn sq-btn--red" data-submit>매입 견적 요청하기</button></div>
    </form>`;
  };

  /* ---------- 접수 완료(방문예약 완료 A안) ---------- */
  const STEPS = [['접수 완료', '<path d="M5 12.5l4.5 4.5L19 7.5"/>'], ['대표 확인', '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'], ['견적 제안', '<path d="M4 7h16v10H4z"/><circle cx="12" cy="12" r="2.5"/>']];
  const icon = d => raw(`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`);
  const row = (href, i, t, attr = '') => html`<a class="vd-ask" href="${href}" ${attr}><span>${i}</span><b>${t}</b>${I.next}</a>`;
  const ask = () => c.kakao ? row(c.kakao, I.talk, '대표에게 문의', raw('target="_blank" rel="noopener"')) : c.tel ? row(c.tel, I.talk, '대표에게 문의') : '';
  function doneView(d) {
    const L = SELL_MODELS.find(x => x[0] === d.car.model)?.[1];
    return html`<section class="sq sq-done"><div class="visit-done" role="status">
      <div class="vd-head"><svg class="vd-check" viewBox="0 0 56 56" width="56" height="56" aria-hidden="true"><circle cx="28" cy="28" r="26.5"/><circle cx="28" cy="28" r="21"/><path d="M19 28.5l6 6 12-13"/></svg>
        <p class="vd-eyebrow">REQUEST RECEIVED</p><h1 tabindex="-1">매입 상담 접수 완료</h1><p class="vd-sub">대표가 차량 정보를 확인한 후 연락드립니다.</p></div>
      <div class="vd-card">${L ? html`<div class="vd-photo sq-done__img"><img src="${IMG(L)}" alt=""></div>` : ''}<div class="vd-info"><b class="vd-model">${d.car.model}</b><small>${[d.car.trim !== UNKNOWN && d.car.trim, `${d.car.year}년식`, `${d.car.km} km`].filter(Boolean).join(' · ')}</small><hr>
        <p class="vd-when"><small>판매 목적</small><b>${PURPOSE[d.purpose]}</b></p><p class="vd-state"><i></i>${CUSTOMER_STATUS[d.status] || '접수 완료'} <small>· 실차 확인 전 가격은 확정되지 않아요</small></p></div></div>
      <ol class="vd-steps" aria-label="진행 단계">${STEPS.map(([t, p], i) => html`<li class="${i === 0 ? 'is-on' : ''}"><span>${icon(p)}</span><small>${t}</small></li>`)}</ol>
      ${d.failed ? html`<p class="sq-warn">사진 ${d.failed}장은 보내지 못했습니다. 아래에서 다시 올려 주세요.</p>` : ''}
      <div class="sq-acts">${row(`#add/${d.id}`, I.add, '사진·증빙·상세 정보 추가')}${row('#my', I.search, '내 견적 조회')}${ask()}${row(to('cars/'), I.grid, '판매 중인 테슬라 둘러보기')}</div>
    </div></section>`;
  }

  /* ---------- 내 견적 조회 ---------- */
  const price = (q2) => html`<div class="sq-price">
    ${q2.final != null ? html`<p class="is-final"><small>최종 매입가 <em>실차 확인 후 확정</em></small><b>${num(q2.final)}<i>만원</i></b></p>` : ''}
    ${q2.offer != null ? html`<p class="${q2.final != null ? 'is-sub' : ''}"><small>대표 제안 가격 <em>실차 확인 전</em></small><b>${num(q2.offer)}<i>만원</i></b>${q2.validUntil ? html`<span>${dstr(q2.validUntil)}까지 유효</span>` : ''}</p>` : ''}
    ${q2.offer == null && q2.final == null ? html`<p class="is-wait"><small>견적</small><b class="sq-wait">대표가 확인하고 있어요</b></p>` : ''}</div>`;
  function myView() {
    if (!who) return html`<section class="sq sq-step sq-my"><header class="sq-hd"><small>MY QUOTE</small><h1>내 견적 조회</h1></header><div id="sqph">${phoneBox('my')}</div><p class="sq-err" role="alert"></p>
      <div class="sq-cta"><a class="sq-btn sq-btn--line" href="#s1">새로 견적 받기</a></div></section>`;
    if (!quotes) { loadQuotes(); return html`<section class="sq sq-step sq-my"><header class="sq-hd"><small>MY QUOTE</small><h1>내 견적 조회</h1></header><p class="sq-hint">불러오는 중…</p></section>`; }
    return html`<section class="sq sq-step sq-my"><header class="sq-hd"><small>MY QUOTE</small><h1>내 견적 조회</h1><p class="sq-who">${A.mask(who.phone)} <button type="button" class="sq-link" data-out>다른 번호</button></p></header>
      ${quotes.length ? html`<ul class="sq-list">${quotes.map(x => {
        const n = x.nMore || 0, req = x.reqAt?.seconds && Date.now() - x.reqAt.seconds * 1000 < 864e5;
        return html`<li class="sq-qt"><div class="sq-qt__hd"><p><b>${x.car.model}</b><small>${[x.car.trim !== UNKNOWN && x.car.trim, `${x.car.year}년식`, `${x.car.km} km`].filter(Boolean).join(' · ')}</small></p><span class="sq-st sq-st--${x.status}">${CUSTOMER_STATUS[x.status] || '접수 완료'}</span></div>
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
  let last = null;
  function draw(focus) {
    const v = view(), id = location.hash.split('/')[1];
    if (v === 's2' && !(st.car.model && st.car.year && st.car.trim && st.car.km)) return go('s1');
    set(root, v === 's1' ? s1() : v === 's2' ? s2() : v === 'my' ? myView() : v === 'add' ? addView(id) : v === 'done' && last ? doneView(last) : entry());
    document.body.dataset.sq = ['s1', 's2', 'my', 'add', 'done'].includes(v) ? v : 'entry';
    if (focus !== false) scrollTo(0, 0);
    if (v === 'done') $('h1', root)?.focus();
    if (document.body.dataset.sq === 'entry') light();
  }
  // 상세 영역만 다시 그린다(스크롤 위치 유지)
  const cur = () => view() === 'add' ? st.addFor : st;
  const redrawMore = () => { const b = $('#sqmore', root); if (b) set(b, detailHtml(cur())); };
  const err = t => { const e = $('.sq-err', root); if (e) e.textContent = t || ''; };

  root.addEventListener('toggle', e => {
    const d = e.target; if (!(d instanceof HTMLDetailsElement)) return; const s = cur(); if (!s) return;
    if (d.classList.contains('sq-more')) { s.detail = d.open; save(); }
    else if (d.classList.contains('sq-gp')) { if (d.open) { s.open = d.dataset.g; root.querySelectorAll('.sq-gp[open]').forEach(x => x !== d && (x.open = false)); } else if (s.open === d.dataset.g) s.open = ''; save(); }
  }, true);

  root.addEventListener('click', async e => {
    const t = e.target;
    if (t.closest('[data-share]')) { track('share', { page: 'sell' }); return shareLink('테슬라 직거래 매입 | PARTNERS', new URL('?utm_source=share&utm_medium=sell', location.href.split(/[?#]/)[0]).href); }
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
      }
      return go(g.dataset.go);
    }
    const rm = t.closest('[data-rm]'); if (rm) { e.preventDefault(); URL.revokeObjectURL(pics[+rm.dataset.rm]?.url); pics.splice(+rm.dataset.rm, 1); return redrawMore(); }
    if (t.closest('[data-out]')) { await A.signOut().catch(() => {}); who = null; quotes = null; conf = null; return draw(false); }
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
    if (t.name === 'phone') { st.phone = t.value.replace(/[^\d-]/g, ''); t.value = st.phone; return save(); }
    if (t.name === 'code') { t.value = t.value.replace(/\D/g, ''); if (t.value.length === 6) verify(); return; }
    if (!k) return;
    const s = cur(), f = GROUPS.flatMap(g => g[2]).find(x => x.k === k);
    let v = t.value; if (f?.t === 'num') { v = v.replace(/\D/g, ''); if (f.u === '%' && +v > 100) v = '100'; t.value = v; }
    if (v.trim()) s.more[k] = v; else delete s.more[k];
    save();
    // 입력 개수만 고친다(다시 그리면 입력 중 키보드가 닫힌다)
    const n = countMore(s.more), b = $('.sq-cnt', root); if (b) { b.hidden = !n; b.textContent = `${n}개 입력`; }
    const gp = t.closest('.sq-gp'), g = gp && GROUPS.find(x => x[0] === gp.dataset.g); if (g) { const m = groupCount(g, s.more); $('summary small', gp).textContent = m ? `${m}개 입력` : g[2].map(x => x.l).join(' · '); }
  });
  root.addEventListener('change', async e => {
    const t = e.target;
    if (t.name === 'consent') { st.consent = t.checked; save(); }
    if (t.name === 'ad') { st.ad = t.checked; save(); }
    if (t.dataset.pics !== undefined) {
      for (const x of [...t.files].slice(0, picMax() - pics.length)) { try { const b = await shrink(x); pics.push({ blob: b, url: URL.createObjectURL(b) }); } catch { toast('열 수 없는 사진 형식입니다. JPG로 올려 주세요.', 'bad'); } }
      redrawMore();
    }
  });

  /* ---------- 휴대전화 인증 ---------- */
  let tick = 0;
  const timer = () => { clearInterval(tick); tick = setInterval(() => { const w = Math.ceil(A.smsWait() / 1000), el = $('[data-timer]', root), b = $('[data-send]', root); if (el) el.textContent = w ? `${w}초 후 다시 받기` : ''; if (b) b.disabled = !!w; if (!w) clearInterval(tick); }, 1000); };
  async function send(b) {
    err(''); const p = $('[name=phone]', root)?.value || '';
    if (!A.e164(p)) return err('휴대전화 번호를 확인해 주세요.');
    b.disabled = true; b.textContent = '보내는 중';
    try { conf = await A.sendCode(p); set($('#sqph', root), phoneBox(view())); timer(); $('[name=code]', root)?.focus(); toast('인증번호를 보냈습니다'); }
    catch (x) { console.error(x); b.disabled = false; b.textContent = conf ? '다시 받기' : '인증번호 받기'; setupFail(x); }
  }
  // 인증 서비스가 준비되지 않았으면 접수를 막고 전화·카카오톡을 안내한다(가짜 완료 금지)
  function setupFail(x) {
    err(A.authText(x));
    if (A.isSetup(x) && !$('.sq-alt', root) && (c.tel || c.kakao)) $('.sq-err', root).insertAdjacentHTML('afterend', String(html`<div class="sq-alt">${c.tel ? html`<a class="sq-mini" href="${c.tel}">전화 접수</a>` : ''}${c.kakao ? html`<a class="sq-mini" href="${c.kakao}" target="_blank" rel="noopener">카카오톡 접수</a>` : ''}</div>`));
  }
  let checking = false;
  async function verify() {
    const i = $('[name=code]', root); if (!conf || !i || checking) return;
    if (i.value.length !== 6) return err('인증번호 6자리를 입력해 주세요.');
    checking = true; err('');
    try { who = await conf.confirm(i.value); conf = null; clearInterval(tick); quotes = null; draw(false); toast('인증했습니다'); }
    catch (x) { console.error(x); err(A.authText(x)); i.select(); }
    finally { checking = false; }
  }

  /* ---------- 보내기 ---------- */
  root.addEventListener('submit', async e => {
    e.preventDefault(); err('');
    const step = e.target.dataset.step;
    if (step === 'add') return sendMore(e.target);
    if (!who) return err('휴대전화 인증을 먼저 해 주세요.');
    if (!st.consent) return err('개인정보 수집·이용 동의가 필요합니다.');
    const b = $('[data-submit]', root), car = { ...st.car }, more = prune(st.more, car.model, car.year), n = countMore(more);
    const id = quoteId(who.uid, car.model, car.year);
    b.disabled = true; b.textContent = '보내는 중';
    try {
      // 같은 번호·같은 차량은 한 번만(서버 규칙도 막는다)
      const mine = quotes || await A.myQuotes().catch(() => []);
      if (mine.some(x => x.id === id)) { quotes = mine; b.disabled = false; b.textContent = '매입 견적 요청하기'; err('이 차량은 이미 접수되어 있어요. 내 견적 조회에서 정보를 더하거나 재견적을 요청해 주세요.'); return; }
      const want = st.purpose === 'switch' ? st.want : [];
      const quote = { car, more, nMore: n, purpose: st.purpose, want, timing: st.timing || '', ad: !!st.ad, consentVer: CONSENT.ver, member: !!st.member };
      const s2 = (s, max) => String(s || '').slice(0, max);
      const detail = { model: car.model, year: car.year, km: `${car.km} km`, kind: { sell: '판매', switch: '교체', price: '가격 확인' }[st.purpose] };
      if (car.trim !== UNKNOWN) detail.trim = car.trim;
      if (st.timing) detail.timing = st.timing;
      if (more.want) detail.price = s2(more.want, 20);
      const opt = [more.ap, more.hw, more.soh && `SOH ${more.soh}%`].filter(Boolean).join(' · '); if (opt) detail.options = s2(opt, 120);
      if (more.acc) detail.accident = s2(more.acc.join(', '), 60);
      if (more.ext || more.int) detail.color = s2([more.ext, more.int && `내장 ${more.int}`].filter(Boolean).join(' / '), 40);
      const sum = [want.length && `희망 모델: ${want.join(', ')}`, n && `상세 ${n}개`, st.member && 'MEMBERS 구매 차량'].filter(Boolean).join(' · '); if (sum) detail.summary = s2(sum, 500);
      const lead = { detail, consent: true, consentVer: CONSENT.ver, sid, src, ad: !!st.ad };
      if (wantCar && st.purpose === 'switch') { quote.vehicleId = lead.vehicleId = wantCar.id; quote.vehicleName = lead.vehicleName = wantCar.name; }
      await A.submit(quote, lead);
      track('lead', { page: 'sell', v: lead.vehicleId });
      // 저장 성공 뒤에 사진을 올린다
      let ok = 0, failed = 0;
      for (const p of pics) { b.textContent = `사진 ${ok + failed + 1}/${pics.length}`; try { await A.uploadPhoto(id, ok, p.blob); ok++; } catch (x) { console.error(x); failed++; } }
      if (ok) await A.update(id, { photos: ok }).catch(console.error);
      last = { id, car, purpose: st.purpose, status: 'new', failed };
      st = blank(); pics = []; quotes = null; try { sessionStorage.removeItem(DRAFT); } catch { /* 없음 */ }
      history.replaceState(null, '', '#done'); draw();
    } catch (x) {
      console.error(x); b.disabled = false; b.textContent = '매입 견적 요청하기';
      err(x.code === 'permission-denied' ? '접수하지 못했습니다. 이미 접수된 차량이거나 지금은 온라인 접수를 받지 않습니다. 전화로 문의해 주세요.' : '접수하지 못했습니다. 인터넷 연결을 확인하시거나 전화로 문의해 주세요.');
    }
  });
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
  draw();
}
