// 관심차량: 저장 목록이 아니라 구매 후보를 비교하고 대표에게 한 번에 묻는 곳 (매물조회 화면 안 ?wish=1).
// 관심 목록은 이 기기에만 있다(비회원). 가격·판매 상태는 늘 지금 서버 값으로 보여 주고, 담을 때 가격과 비교한다
import { $, set, html, raw, num, man, km, toast } from './util.js';
import { configured } from './firebase.js';
import * as api from './public-api.js';
import * as S from './suite-api.js';
import { STATUS, fullName, keyFacts, canFeature, relatedCars } from './model.js';
import { wish, wishMeta, setWish, drawWishCount, to } from './site.js';
import { shareLink } from './detail.js';
import { track, trackWish } from './track.js';
import { sheet, pickSheet, askSheet } from './asksheet.js';

const svg = p => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`);
const I = {
  heart: svg('<path d="M12 20.5S3.5 15.5 3.5 9.3A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.7c0 6.2-8.5 11.2-8.5 11.2z"/>'),
  cmp: svg('<rect x="3" y="5" width="7.5" height="14" rx="2"/><rect x="13.5" y="5" width="7.5" height="14" rx="2"/>'),
  bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>'),
  share: svg('<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5"/>'),
  down: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'), up: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  next: svg('<path d="M9 6l6 6-6 6"/>'), check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
};
const SORTS = { saved: '최근 저장순', price: '가격순', drop: '가격 인하순' };
const AK = 'wish-alert'; // 가격 알림 동의(이 기기). 발송 기능이 연결되기 전까지는 설정만 남긴다
const alertGet = () => { try { return JSON.parse(localStorage.getItem(AK) || 'null') || {}; } catch { return {}; } };
const alertSet = o => { try { localStorage.setItem(AK, JSON.stringify(o)); } catch {} };
const short = n => n >= 10000 ? `${num(Math.round(n / 1000) / 10)}억` : `${num(n)}만`;

/* el: 그릴 자리, listed: 지금 판매 중·계약 진행 차량(매물조회가 받은 것), ctx: { failed } */
export function wishView(el, listed, { failed } = {}) {
  let extra = new Map(), loaded = false, edit = false, picked = new Set(), sort = 'saved', ctx = null;
  const contact = () => ctx ||= Promise.all([api.getDealer().catch(() => null), api.getHome().catch(() => ({}))]).then(([dealer, home]) => ({ dealer, home }));
  // 판매 목록에 없는 관심차량(판매 완료 또는 비공개·삭제)은 따로 확인한다. 비공개·삭제는 서버 규칙이 막아 null로 온다
  async function load() {
    const miss = wish.list().filter(id => !listed.some(v => v.id === id) && !extra.has(id));
    if (configured && !failed && miss.length) { const got = await Promise.all(miss.map(id => S.getVehicleLite(id).catch(() => undefined))); miss.forEach((id, i) => { if (got[i] !== undefined) extra.set(id, got[i]); }); }
    loaded = true;
  }
  const carOf = id => listed.find(v => v.id === id) || extra.get(id) || null;
  function rows() {
    const meta = wishMeta.all(), ids = wish.list(); let fill = false;
    const out = ids.map((id, i) => {
      const v = carOf(id), m = meta[id] || {};
      // 예전에 담아 둔 차(기록 없음)는 지금 가격을 시작점으로 남긴다. 이후의 실제 변동만 보인다
      if (v && v.price > 0 && !(m.p > 0)) { meta[id] = { ...m, p: v.price, n: fullName(v) }; fill = true; }
      const st = !v ? 'gone' : v.status === 'sold' ? 'sold' : v.status, base = meta[id]?.p, diff = v && st !== 'sold' && base > 0 && v.price > 0 ? v.price - base : 0;
      return { id, i, v, st, diff, was: base, want: +m.want || 0, name: v ? fullName(v) : m.n || '더 이상 볼 수 없는 차량' };
    });
    if (fill) wishMeta.save(meta);
    const rank = r => ({ available: 0, contract: 1, preparing: 1, sold: 2, gone: 3 })[r.st] ?? 2;
    const by = { saved: (a, b) => b.i - a.i, price: (a, b) => (a.v?.price || 9e9) - (b.v?.price || 9e9), drop: (a, b) => a.diff - b.diff || b.i - a.i };
    return out.sort((a, b) => rank(a) - rank(b) || by[sort](a, b));
  }
  const pic = v => { const u = api.urls(v.id, v.cover.mid); return html`<img src="${u.s}" srcset="${u.s} 480w, ${u.m} 1080w" sizes="40vw" alt="" loading="lazy" decoding="async" width="480" height="300">`; };
  function card(r) {
    const { v, st, diff } = r, go = v && st !== 'gone' ? to('car/?id=' + r.id) : '';
    const opt = v ? keyFacts(v).map(f => f[0]).filter(t => !/^배터리|^무사고/.test(t)).concat(v.tesla?.hw && !['unknown', 'other'].includes(v.tesla.hw) ? [v.tesla.hw] : []).slice(0, 2) : [];
    const meta = v ? [v.year ? `${v.year}년` : '', v.km != null ? km(v.km) : ''].filter(Boolean).join(' · ') : '';
    const reach = v && st === 'available' && r.want && v.price <= r.want;
    return html`<article class="wc wc--${st} ${edit && picked.has(r.id) ? 'is-picked' : ''}" data-wid="${r.id}">
      ${edit ? html`<button type="button" class="wc__pick" data-wpick="${r.id}" role="checkbox" aria-checked="${picked.has(r.id)}" aria-label="${r.name} 선택">${I.check}</button>` : ''}
      <div class="wc__top">
        ${go ? html`<a class="wc__img" href="${go}" tabindex="-1" aria-hidden="true">${pic(v)}${st === 'sold' ? html`<span class="wc__so">SOLD OUT</span>` : ''}</a>` : html`<span class="wc__img wc__img--none">${v ? pic(v) : I.heart}</span>`}
        <div class="wc__info">
          ${st !== 'available' ? html`<p class="wc__st wc__st--${st}">${st === 'gone' ? '판매 종료' : STATUS[st] || STATUS.sold}</p>` : reach ? html`<p class="wc__st wc__st--want">희망 가격 도달</p>` : ''}
          <h3>${go ? html`<a href="${go}">${v.model}</a>` : v ? v.model : r.name}${v?.trim ? html`<small>${v.trim}</small>` : ''}</h3>
          ${v && st !== 'gone' ? html`<p class="wc__price">${diff < 0 ? html`<s><span class="sr">담을 때 가격 </span>${num(r.was)}</s>` : ''}<b>${man(v.price)}</b>${diff ? html`<em class="${diff < 0 ? 'is-down' : 'is-up'}">${diff < 0 ? I.down : I.up}<span class="sr">${diff < 0 ? '인하' : '상승'} </span>${short(Math.abs(diff))}</em>` : ''}</p>` : ''}
          ${meta ? html`<p class="wc__meta">${meta}</p>` : ''}
          ${opt.length && st !== 'gone' ? html`<p class="wc__opt">${opt.map(o => html`<span>${o}</span>`)}</p>` : ''}
        </div>
        ${edit ? '' : html`<button type="button" class="wc__heart" data-wx="${r.id}" aria-label="${r.name} 관심 해제">${I.heart}</button>`}
      </div>
      ${edit || st === 'gone' ? '' : html`<div class="wc__acts">${st === 'sold'
        ? html`<a href="${to('cars/?model=' + encodeURIComponent(v.model))}">비슷한 차 보기</a>`
        : html`<a href="${go}">차량 상세</a><a href="${to('contact/?car=' + r.id)}" class="is-main" data-ev="cta" data-v="wish-car">${st === 'contract' ? '대기 문의' : '상담하기'}</a>`}</div>`}
    </article>`;
  }
  /* 함께 볼 만한 차량: 관심차량마다 같은 모델·비슷한 가격·같은 구매 목적 점수가 높은 차를 번갈아 모은다. 이미 담은 차와 판매 완료는 뺀다 */
  function also(list) {
    const pool = listed.filter(c => canFeature(c) && !wish.has(c.id)), per = list.filter(r => r.v).map(r => relatedCars(r.v, pool)), out = [];
    for (let i = 0; i < 8 && out.length < 8; i++) for (const l of per) if (l[i] && !out.includes(l[i]) && out.length < 8) out.push(l[i]);
    return out;
  }
  function draw() {
    if (!loaded) { set(el, html`<section class="wv"><div class="wv__head"><h1>관심차량</h1></div><div class="wv__list" aria-busy="true">${[1, 2].map(() => html`<div class="wc wc--skel"></div>`)}</div></section>`); load().then(draw); return; }
    const list = rows(), n = list.length, live = list.filter(r => r.v && r.st !== 'sold' && r.st !== 'gone'), more = n ? also(list) : [], al = alertGet();
    if (failed) return set(el, html`<section class="wv"><div class="empty" role="alert"><b>차량 정보를 불러오지 못했습니다</b>인터넷 연결을 확인해 주세요.<br><button type="button" data-reload>다시 시도</button></div></section>`);
    if (!n) { edit = false; return set(el, html`<section class="wv wv--empty"><span class="wv__eh">${I.heart}</span><p>아직 관심차량이 없습니다.</p><button class="btn btn--light" type="button" data-reset>매물 둘러보기</button></section>`); }
    picked = new Set([...picked].filter(id => wish.has(id)));
    set(el, html`<section class="wv ${edit ? 'is-edit' : ''}">
      <div class="wv__head"><h1>관심차량 <b>${n}</b>대</h1>
        <label class="wv__sort"><span class="sr">정렬</span><select data-wsort>${Object.entries(SORTS).map(([k, l]) => html`<option value="${k}" ${k === sort ? raw('selected') : ''}>${l}</option>`)}</select></label>
        <button type="button" class="wv__edit" data-wedit aria-pressed="${edit}">${edit ? '완료' : '편집'}</button></div>
      <div class="wv__tools"><button type="button" data-wcmp>${I.cmp}<span>차량 비교</span></button><button type="button" data-walert class="${al.on ? 'is-on' : ''}">${I.bell}<span>가격 알림${al.on ? html`<i>ON</i>` : ''}</span></button></div>
      <div class="wv__list">${list.map(card)}</div>
      ${live.length && !edit ? html`<section class="wv__ask"><p>어떤 차량이 더 좋을까요?</p><button type="button" class="wv__askbtn" data-wask>대표에게 추천받기${I.next}</button><button type="button" class="wv__share" data-wshare>${I.share}관심차량 공유</button></section>` : ''}
      ${more.length && !edit ? html`<section class="wv__more"><h2>함께 볼 만한 차량</h2><ul>${more.map(c => html`<li><a href="${to('car/?id=' + c.id)}"><span class="wv__mimg">${pic(c)}</span><b>${c.model}</b><small>${c.trim || ''}</small><em>${man(c.price)}</em></a></li>`)}</ul></section>` : ''}
      ${edit ? html`<div class="wv__bar"><button type="button" data-wall>${picked.size === n ? '선택 해제' : '전체 선택'}</button><button type="button" class="btn btn--red" data-wdel ${picked.size ? '' : raw('disabled')}>관심 해제${picked.size ? ` ${picked.size}대` : ''}</button></div>` : ''}
    </section>`);
  }
  const unwish = id => { setWish(id, false); trackWish(id, false, 'wish'); };
  const liveCars = () => rows().filter(r => r.v && r.st !== 'sold' && r.st !== 'gone').map(r => r.v);

  function compareFlow() {
    const cars = liveCars();
    if (cars.length < 2) return toast('판매 중인 관심차량이 2대 이상이면 비교할 수 있습니다');
    const open = ids => { location.href = to('compare/?ids=' + ids.join(',')); };
    if (cars.length === 2) return open(cars.map(v => v.id));
    pickSheet({ title: '비교할 차량', cars, sel: new Set(cars.slice(0, 2).map(v => v.id)), min: 2, max: 3, act: k => k < 2 ? '2대 이상 골라 주세요' : `${k}대 비교하기`, go: open });
  }
  function shareFlow() {
    const cars = rows().filter(r => r.v && r.st !== 'gone').map(r => r.v);
    const go = ids => { track('share', { page: 'wish', n: ids.length }); shareLink('관심차량', `${to('compare/')}?ids=${ids.join(',')}&view=list`); };
    pickSheet({ title: '관심차량 공유', cars, sel: new Set(cars.map(v => v.id)), act: k => k ? `${k}대 공유하기` : '차량을 골라 주세요', go });
  }
  /* 가격 알림: 가격 인하·희망 가격 도달 알림 신청. 발송 시스템이 연결되기 전까지는 동의와 희망 가격만 이 기기에 남기고,
     희망 가격에 닿으면 이 화면에 표시한다. 연락처는 받지 않는다 */
  function alertFlow() {
    const cars = liveCars(), meta = wishMeta.all(), a = { ...alertGet() }, want = Object.fromEntries(cars.map(v => [v.id, meta[v.id]?.want || '']));
    let agree = !!a.on;
    sheet('가격 알림', body => set(body, html`
      <p class="wsh__hint">가격이 내려가거나 희망 가격에 닿으면 알려 드립니다.</p>
      ${cars.length ? html`<ul class="wsh__want">${cars.map(v => html`<li><span><b>${fullName(v)}</b><small>지금 ${man(v.price)}</small></span><label><span class="sr">${fullName(v)} 희망 가격</span><input type="number" inputmode="numeric" min="0" step="10" placeholder="희망 가격" value="${want[v.id]}" data-want="${v.id}"><i>만원</i></label></li>`)}</ul>` : ''}
      <button type="button" class="wsh__agree" role="checkbox" aria-checked="${agree}" data-agree><i>${I.check}</i>가격 알림 수신에 동의합니다</button>
      <p class="wsh__note">알림 발송은 준비 중입니다. 지금은 설정이 이 기기에 저장되고, 희망 가격에 닿으면 관심차량 화면에 표시됩니다.</p>
      <div class="wsh__foot wsh__foot--col"><button class="btn btn--light" type="button" data-asave ${agree ? '' : raw('disabled')}>알림 신청</button>${a.on ? html`<button class="btn btn--line" type="button" data-aoff>알림 해제</button>` : ''}</div>`),
    (e, { redraw, close }) => {
      if (e.target.closest('[data-agree]')) { agree = !agree; return redraw(); }
      if (e.target.closest('[data-asave]')) {
        const m = wishMeta.all(); for (const [id, x] of Object.entries(want)) if (m[id]) { const w = Math.round(+x); if (w > 0) m[id].want = w; else delete m[id].want; }
        wishMeta.save(m); alertSet({ on: true, at: Date.now() }); track('cta', { page: 'wish', v: 'alert' }); toast('가격 알림을 신청했습니다'); close(); draw();
      }
      if (e.target.closest('[data-aoff]')) { alertSet({ on: false, at: Date.now() }); toast('가격 알림을 해제했습니다'); close(); draw(); }
    }).d.addEventListener('input', e => { const id = e.target.dataset.want; if (id) want[id] = e.target.value.replace(/\D/g, '').slice(0, 6); });
  }

  el.addEventListener('change', e => { if (e.target.matches('[data-wsort]')) { sort = e.target.value; draw(); } });
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.wx) { unwish(d.wx); drawWishCount(); draw(); toast('관심차량에서 뺐습니다'); }
    else if ('wedit' in d) { edit = !edit; picked.clear(); draw(); }
    else if (d.wpick) { picked.has(d.wpick) ? picked.delete(d.wpick) : picked.add(d.wpick); draw(); }
    else if ('wall' in d) { const all = wish.list(); picked = picked.size === all.length ? new Set() : new Set(all); draw(); }
    else if ('wdel' in d) { const k = picked.size; picked.forEach(unwish); picked.clear(); edit = false; drawWishCount(); draw(); toast(`${k}대를 관심차량에서 뺐습니다`); }
    else if ('wcmp' in d) compareFlow();
    else if ('wshare' in d) shareFlow();
    else if ('walert' in d) alertFlow();
    else if ('wask' in d) { b.disabled = true; contact().then(c => askSheet(liveCars(), c, 'wish')).finally(() => { b.disabled = false; }); }
  });
  return { draw, reset: () => { edit = false; picked.clear(); } };
}
