// 나에게 맞는 테슬라 찾기. 고르는 일은 정해진 규칙으로 실제 재고에서만 한다. AI(설정 시)는 고른 차량의 맞춤 설명만 덧붙인다
// 질문: 한 화면에 질문 하나, 아래 같은 너비 두 버튼(건너뛰기 · 바로 결과 보기 n대). 결과: 요약 1화면 + 차 한 대당 1화면(스마트폰은 화면 단위 넘김)
import { $, set, html, man, km, toast } from '../core/util.js';
import { pushState, subscribeAlerts } from '../core/push.js';
import { sheet, ways } from '../core/asksheet.js';
import { contactLinks } from '../core/detail.js';
import { configured } from '../core/firebase.js';
import * as api from '../core/public-api.js';
import { to } from '../core/site.js';
import { pic } from '../core/card.js';
import { STATUS, fullName } from '../core/model.js';
import { wish, setWish, drawWishCount } from '../core/site.js';
import { findFit } from '../core/calc.js';
import { track, trackWish, recStart, recDone, recNext } from '../core/track.js';
import { explain } from '../core/ai.js';

const label = (k, v) => Q.find(q => q[0] === k)[2].find(x => x[0] === v)?.[1] || '';
// [값, 질문 화면 문구, 결과 요약 칩(짧게)]
const Q = [
  ['budget', '희망 예산은 어느 정도인가요?', [['3500', '3,500만원 이하', '3,500만 이하'], ['4500', '4,500만원 이하', '4,500만 이하'], ['6000', '6,000만원 이하', '6,000만 이하'], ['9000', '9,000만원 이하', '9,000만 이하']]],
  ['model', '마음에 둔 모델이 있나요?', [['Model 3', 'Model 3'], ['Model Y', 'Model Y'], ['Model S', 'Model S'], ['Model X', 'Model X'], ['any', '아직 모르겠다', '모델 무관']]],
  ['people', '주로 몇 명이 타나요?', [['few', '혼자 또는 둘', '1~2명'], ['many', '가족이 함께', '가족 탑승']]],
  ['purpose', '가장 중요한 용도는 무엇인가요?', [['commute', '출퇴근'], ['family', '가족용'], ['trip', '여행과 주말', '여행·주말']]],
  ['distance', '장거리 주행이 잦은가요?', [['long', '자주 다닌다', '장거리 잦음'], ['short', '가끔 또는 거의 없다', '장거리 적음']]],
  ['charge', '충전 환경은 어떤가요?', [['home', '집에서 충전 가능', '집 충전'], ['work', '직장·근처 충전소', '직장 충전'], ['none', '아직 모르겠다', '충전 미정']]],
  ['taste', '어느 쪽이 더 끌리나요?', [['space', '넉넉한 공간'], ['perf', '강한 성능'], ['eco', '부담 없는 가격', '가격 부담 적게']]],
  ['prio', '차를 고를 때 가장 중요한 것은?', [['price', '가격', '가격 우선'], ['km', '짧은 주행거리', '주행거리 우선'], ['year', '최근 연식', '연식 우선']]],
  ['timing', '언제쯤 구매할 생각인가요?', [['now', '한 달 안에'], ['soon', '3개월 안에'], ['later', '천천히 알아보는 중', '천천히']]],
];
const chip = (k, v) => { const o = Q.find(q => q[0] === k)[2].find(x => x[0] === v); return o ? o[2] || o[1] : ''; };
const esc = s => String(s).replace(/[&<>"']/g, x => `&#${x.charCodeAt(0)};`);
const IC = {
  back: html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>`,
  next: html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`,
  down: html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`,
  heart: html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5S3.5 15.5 3.5 9.3A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.7c0 6.2-8.5 11.2-8.5 11.2z"/></svg>`,
};

export default async function (root, { home }) {
  let cars = [], failed = false; if (configured) try { cars = (await api.getListed()).filter(v => v.status === 'available'); } catch (e) { console.error(e); failed = true; }
  const a = {}; let i = 0, pw = 0, dir = 1, busy = false;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fit = () => findFit({ ...a, budget: a.budget ? +a.budget : 0 }, cars);
  const step = () => {
    const [k, title, opts] = Q[i], any = Object.keys(a).length, n = any ? fit().length : 0;
    document.documentElement.classList.remove('find-res');
    set(root, html`<section class="pg pg--find fq"><div class="fq__top"><button class="fq__back" type="button" data-back aria-label="이전 질문" ${i ? '' : 'hidden'}>${IC.back}이전</button><p class="find__n" aria-live="polite">${i + 1} / ${Q.length}</p></div>
      <div class="find__bar"><i style="width:${pw}%"></i></div><div class="fq__q ${dir > 0 ? 'is-next' : 'is-prev'}"><h1 tabindex="-1">${title}</h1>
      <div class="find__o">${opts.map(([v, l]) => html`<button type="button" data-v="${v}" aria-pressed="${a[k] === v}">${l}</button>`)}</div></div>
      <div class="fq__foot"><button class="btn btn--line" type="button" data-skip>건너뛰기</button><button class="btn btn--line fq__now" type="button" data-now ${any ? '' : 'disabled'}>바로 결과 보기${any ? html` <b>${n}대</b>` : ''}</button></div>
      <p class="fq__hint">${any ? '지금까지 고른 조건으로 바로 볼 수 있어요' : '고를수록 나에게 맞는 차가 좁혀져요'}</p></section>`);
    const w = (i + 1) / Q.length * 100, bar = $('.find__bar i', root); pw = w; busy = false;
    requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = w + '%'; }));
    if (i) $('h1', root).focus({ preventScroll: true });
  };
  const result = (fx = false) => {
    const all = fit(), R = all.slice(0, 3); if (!failed) recDone(a, R.length, 'find');
    const chips = Q.filter(q => q[0] !== 'timing' && a[q[0]]).map(q => chip(q[0], a[q[0]]));
    const head = failed ? '차량 정보를 불러오지 못했어요' : R.length ? (all.length > R.length ? `가장 잘 맞는 ${R.length}대` : `조건에 맞는 차량 ${R.length}대`) : '지금은 맞는 차량이 없어요';
    const sub = failed ? '잠시 후 다시 시도해 주세요.' : R.length ? (all.length > R.length ? `맞는 차량 ${all.length}대 중 조건에 가까운 순서예요.` : '고르신 조건과 실제 재고를 비교했어요.') : '다른 차를 억지로 권하지 않아요. 조건을 남겨주시면 맞는 차가 들어올 때 연락드려요.';
    document.documentElement.classList.toggle('find-res', R.length > 0);
    set(root, html`<section class="pg pg--find fr${fx ? ' fr--in' : ''}">
      <div class="fr__s fr__sum" style="--c:${chips.length}"><div class="fr__head"><h1 tabindex="-1">${head}</h1><p class="muted">${sub}</p></div>
        ${chips.length ? html`<ul class="fr__c" aria-label="고른 조건">${chips.map((c, n) => html`<li style="--d:${n}">${c}</li>`)}</ul>` : ''}
        ${R.length ? html`<ol class="fr__list">${R.map((r, n) => html`<li style="--d:${n}"><a href="#fr-${n + 1}" data-go="${n + 1}"><span class="fr__th">${pic(r.v, '96px', true)}</span><span class="fr__nm"><b>${fullName(r.v)}</b><small><em>${man(r.v.price)}</em>${r.v.year}년 · ${km(r.v.km)}</small></span>${IC.next}</a></li>`)}</ol>` : ''}
        <div class="fr__act"><button class="btn btn--line" type="button" data-again>다시 고르기</button>${R.length > 1 ? html`<a class="btn btn--line" data-rn="compare" href="${to('compare/?ids=' + R.map(r => r.v.id).join(','))}">${R.length}대 비교하기</a>` : html`<button class="btn btn--light" type="button" data-want>원하는 조건 남기기</button>`}</div>
        ${R.length > 1 ? html`<button class="fr__want" type="button" data-want>원하는 차가 없나요? <u>조건 남기기</u></button>` : ''}
        ${R.length ? html`<button class="fr__more" type="button" data-go="1" aria-label="첫 번째 차량 보기">${IC.down}</button>` : ''}</div>
      ${R.map((r, n) => { const v = r.v, name = fullName(v); return html`<article class="fr__s fr__car" id="fr-${n + 1}">
        <div class="fr__img">${pic(v, '(min-width:981px) 520px, 100vw', n === 0)}<span class="fr__no">${n + 1} / ${R.length}</span>
          <button class="fr__wish" type="button" data-wish="${v.id}" aria-pressed="${wish.has(v.id)}" aria-label="${name} 관심 차량">${IC.heart}</button></div>
        <div class="fr__info"><p class="st st--${v.status}">${STATUS[v.status]}</p><h2><a href="${to('car/?id=' + v.id)}">${name}</a></h2>
          <p class="fr__meta">${[`${v.year}년`, km(v.km), v.extColor, v.ev?.soh != null ? `배터리 ${v.ev.soh}%` : ''].filter(Boolean).join(' · ')}</p>
          <p class="fr__price">${man(v.price)}</p>
          <ul class="fit__w" data-fit="${v.id}">${r.why.map(w => html`<li>${w}</li>`)}</ul>
          ${r.note.length ? html`<p class="fr__note">확인해 주세요: ${r.note.join(', ')}</p>` : ''}</div>
        <div class="fr__foot"><button class="btn btn--line" type="button" data-calc="${v.id}">할부 계산</button><a class="btn btn--light" href="${to('car/?id=' + v.id)}">자세히 보기</a></div>
      </article>`; })}
    </section>`);
    $('h1', root).focus({ preventScroll: true }); scrollTo(0, 0);
    if (R.length && !failed) explain(a, R.map(r => r.v.id)).then(m => { for (const [id, t] of Object.entries(m || {})) { const u = root.querySelector(`[data-fit="${CSS.escape(id)}"]`); u?.insertAdjacentHTML('afterend', `<p class="fit__ai"><b>맞춤 설명</b><span>${esc(t)}</span><small>자동 작성 · 가격·상태는 차량 정보 기준</small></p>`); } });
  };
  // 마음에 드는 차가 없을 때(v4.14): 고른 조건 그대로 한 화면. 입고 알림(모델을 고른 경우, 휴대폰 알림 가능 기기) · 대표에게 조건 맡기기 · 다시 찾기
  let ctx = null;
  const wantSheet = async () => {
    track('cta', { page: 'find', v: 'want' });
    const { dealer, home: h } = await (ctx ||= Promise.all([api.getDealer().catch(() => null), api.getHome().catch(() => home || {})]).then(([dealer, home]) => ({ dealer, home })));
    const model = a.model && a.model !== 'any' ? a.model : '', chips = Q.filter(q => a[q[0]]).map(q => chip(q[0], a[q[0]])), c = contactLinks(dealer, h), open = h?.formsOpen === true;
    const all = Q.filter(q => a[q[0]]).map(q => `${q[1].replace(/\?$/, '')}: ${label(q[0], a[q[0]])}`).join(' / ');
    await Promise.all(['wish.css', 'consult.css'].map(f => document.querySelector(`link[href$="${f}"]`) ? 0 : new Promise(r => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '../css/' + f; l.onload = l.onerror = r; document.head.append(l); })));
    const s = sheet('원하는 차, 대신 찾아 드릴게요', body => {
      if ($('.fw', body)) return;
      set(body, html`<div class="fw"><p class="fw__lead">고르신 조건 그대로 기억해 둘게요.</p>
        ${chips.length ? html`<ul class="fr__c fw__c" aria-label="고른 조건">${chips.map(x => html`<li>${x}</li>`)}</ul>` : ''}
        ${model && pushState() === 'ok' ? html`<button class="btn btn--gold fw__push" type="button" data-push>${model} 입고되면 알림 받기</button>` : ''}
        ${open ? html`<p class="fw__or"><span>대표에게 조건 맡기기</span></p><div class="lf"></div>` : html`<p class="fw__or"><span>대표에게 바로 물어보기</span></p>${ways(c, 'row')}`}
        <button class="fw__again" type="button" data-again>조건 바꿔 다시 찾기</button></div>`);
    }, (e, { close }) => {
      const b = e.target.closest('button'); if (!b) return;
      if ('again' in b.dataset) { close(); i = 0; pw = 0; dir = 1; scrollTo(0, 0); step(); }
      else if ('push' in b.dataset) { b.disabled = true; subscribeAlerts([{ kind: 'stock', model }]).then(() => { b.textContent = '알림 신청 완료'; toast(`${model} 입고되면 휴대폰 알림으로 알려 드릴게요`); track('cta', { page: 'find', v: 'stock_push' }); }, err => { console.error(err); b.disabled = false; toast(err.message?.includes('허용') ? err.message : '휴대폰 알림을 켜지 못했어요. 대표에게 맡겨 주세요'); }); }
    });
    s.d.classList.add('wsh--cs', 'wsh--fw');
    if (!open) return;
    const { leadForm } = await import('../core/leadform.js');
    leadForm($('.lf', s.d), 'want', { home: h, dealer, compact: true, prefill: { purpose: a.purpose ? label('purpose', a.purpose) : '' },
      fields: { model, budget: a.budget ? `${(+a.budget).toLocaleString('ko-KR')}만원 이하` : '', timing: a.timing ? label('timing', a.timing) : '', topic: '맞춤 차량 찾기 조건 맡기기' },
      extra: { summary: `맞춤 차량 찾기 조건: ${all || '고른 조건 없음'}` },
      onDone: () => { track('cta', { page: 'find', v: 'want_lead' }); $('.fw__push', s.d)?.remove(); $('.fw__c', s.d)?.remove(); $('.fw__lead', s.d)?.remove(); $('.fw__or', s.d)?.remove(); } });
  };
  // 결과 등장(v4.16): 약 1초 '고르는 중'(황금 고리) → 조건이 하나씩 황금색으로 체크 → 차가 차례로. 화면을 누르면 바로 건너뜀
  const reveal = () => {
    const n = Object.keys(a).filter(k => k !== 'timing').length;
    if (calm || failed || !n || !fit().length) return result();
    document.documentElement.classList.remove('find-res'); scrollTo(0, 0);
    set(root, html`<section class="pg pg--find fx" role="status" aria-live="polite"><div class="fx__ring" aria-hidden="true"><i></i></div><p class="fx__t">조건 ${n}개로 고르는 중</p><p class="fx__s">판매 중인 ${cars.length}대를 하나씩 비교하고 있어요</p></section>`);
    let t = 0; const go = () => { if (t === -1) return; clearTimeout(t); t = -1; root.removeEventListener('pointerdown', go); result(true); };
    t = setTimeout(go, 1100); root.addEventListener('pointerdown', go);
  };
  const next = () => { i + 1 < Q.length ? (i++, step()) : reveal(); };
  root.addEventListener('click', e => {
    const ln = e.target.closest('a[data-rn]'); if (ln) return recNext(ln.dataset.rn, 'find');
    const go = e.target.closest('[data-go]'); if (go) { e.preventDefault(); document.getElementById('fr-' + go.dataset.go)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
    if ('want' in d) return wantSheet();
    if (d.v || 'skip' in d || 'now' in d) recStart('find');
    if (busy) return;
    if (d.v) { a[Q[i][0]] = d.v; dir = 1; busy = true; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); b.classList.add('is-pick'); setTimeout(next, calm ? 0 : 280); } else if ('skip' in d) { delete a[Q[i][0]]; dir = 1; next(); } else if ('back' in d) { i--; dir = -1; step(); } else if ('now' in d) reveal(); else if ('again' in d) { i = 0; pw = 0; dir = 1; scrollTo(0, 0); step(); }
    else if (d.wish) { const on = !wish.has(d.wish); setWish(d.wish, on, cars.find(c => c.id === d.wish)); b.setAttribute('aria-pressed', on); drawWishCount(); trackWish(d.wish, on, 'find'); }
    else if (d.calc) location.href = to('cost/?id=' + d.calc);
  });
  step();
}
