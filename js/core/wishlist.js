// 관심차량: 저장 목록이 아니라 구매 후보를 비교하고 대표에게 한 번에 묻는 곳 (매물조회 화면 안 ?wish=1).
// 관심 목록은 이 기기에만 있다(비회원). 가격·판매 상태는 늘 지금 서버 값으로 보여 주고, 담을 때 가격과 비교한다
import { $, set, html, raw, num, man, km, toast, dateText as dt } from './util.js';
import { configured, demo } from './firebase.js';
import { SHOW } from './show.js';
import { cached } from './member.js';
import * as api from './public-api.js';
import * as S from './suite-api.js';
import { STATUS, fullName, keyFacts, canFeature, relatedCars } from './model.js';
import { wish, wishMeta, setWish, drawWishCount, to } from './site.js';
import { shareLink } from './detail.js';
import { track as track_, trackWish } from './track.js';
import { sheet, pickSheet, askSheet } from './asksheet.js';
import { stepChart, sinceSteps, mdText } from './pricecomp.js';

const svg = p => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`);
const I = {
  heart: svg('<path d="M12 20.5S3.5 15.5 3.5 9.3A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.7c0 6.2-8.5 11.2-8.5 11.2z"/>'),
  cmp: svg('<rect x="3" y="5" width="7.5" height="14" rx="2"/><rect x="13.5" y="5" width="7.5" height="14" rx="2"/>'),
  bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>'),
  share: svg('<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5"/>'),
  down: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'), up: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  chat: svg('<path d="M4 5.5h16v10H9l-4 3.5v-3.5H4z"/>'),
  next: svg('<path d="M9 6l6 6-6 6"/>'), chev: svg('<path d="M7 10l5 5 5-5"/>'), check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  sort: svg('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
  pen: svg('<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>'),
};
const FILTERS = { all: '전체', chg: '가격 변동', down: '가격 인하', sold: '판매 완료' };
const SORTS = { saved: '최근 저장순', price: '가격순', drop: '가격 인하순' };
const AK = 'wish-alert'; // 가격 알림 동의(이 기기). 발송 기능이 연결되기 전까지는 설정만 남긴다
const alertGet = () => { try { return JSON.parse(localStorage.getItem(AK) || 'null') || {}; } catch { return {}; } };
const alertSet = o => { try { localStorage.setItem(AK, JSON.stringify(o)); } catch {} };
const short = n => n >= 10000 ? `${num(Math.round(n / 1000) / 10)}억` : `${num(n)}만`;

/* el: 그릴 자리, listed: 지금 판매 중·계약 진행 차량(매물조회가 받은 것), ctx: { failed } */
export function wishView(el, listed, { failed } = {}) {
  let extra = new Map(), loaded = false, edit = false, picked = new Set(), sort = 'saved', ctx = null, filter = 'all';
  const opened = new Set(), hist = new Map(); // 가격 그래프는 펼칠 때만 그 차의 기록을 읽는다(읽기 비용)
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
      // 담을 때 가격 기록이 없으면 복원하지 않고, 지금부터 추적한다(fill 표시)
      if (v && v.price > 0 && !(m.p > 0)) { meta[id] = { ...m, p: v.price, t: Date.now(), n: fullName(v), fill: 1 }; fill = true; }
      const st = !v ? 'gone' : v.status === 'sold' ? 'sold' : v.status, base = meta[id]?.p, diff = v && st !== 'sold' && base > 0 && v.price > 0 ? v.price - base : 0;
      return { id, i, v, st, diff, was: base, m: meta[id] || m, want: +m.want || 0, name: v ? fullName(v) : m.n || '더 이상 볼 수 없는 차량' };
    });
    if (fill) wishMeta.save(meta);
    const rank = r => ({ available: 0, contract: 1, preparing: 1, sold: 2, gone: 3 })[r.st] ?? 2;
    const by = { saved: (a, b) => b.i - a.i, price: (a, b) => (a.v?.price || 9e9) - (b.v?.price || 9e9), drop: (a, b) => a.diff - b.diff || b.i - a.i };
    return out.sort((a, b) => rank(a) - rank(b) || by[sort](a, b));
  }
  const pic = v => { const u = api.urls(v.id, v.cover.mid); return html`<img src="${u.s}" srcset="${u.s} 480w, ${u.m} 1080w" sizes="40vw" alt="" loading="lazy" decoding="async" width="480" height="300">`; };
  function card(r) {
    const { v, st, diff } = r, go = v && st !== 'gone' ? to('car/?id=' + r.id) : '';
    const opt = v ? keyFacts(v).map(f => f[0]).filter(t => !/^배터리|^무사고/.test(t)).concat(v.tesla?.hw && !['unknown', 'other'].includes(v.tesla.hw) ? [v.tesla.hw] : []).filter((x, i, l) => l.indexOf(x) === i).slice(0, 2) : [];
    const meta = v ? [v.year ? `${v.year}년` : '', v.km != null ? km(v.km) : ''].filter(Boolean).join(' · ') : '';
    const reach = SHOW.want && v && st === 'available' && r.want && v.price <= r.want;
    return html`<article class="wc wc--${st} ${edit && picked.has(r.id) ? 'is-picked' : ''}" data-wid="${r.id}">
      ${edit ? html`<button type="button" class="wc__pick" data-wpick="${r.id}" role="checkbox" aria-checked="${picked.has(r.id)}" aria-label="${r.name} 선택">${I.check}</button>` : ''}
      <div class="wc__top">
        ${go ? html`<span class="wc__img">${pic(v)}${st === 'sold' ? html`<span class="wc__so">SOLD OUT</span>` : ''}</span>` : html`<span class="wc__img wc__img--none">${v ? pic(v) : I.heart}</span>`}
        <div class="wc__info">
          ${st !== 'available' ? html`<p class="wc__st wc__st--${st}">${st === 'gone' ? '판매 종료' : STATUS[st] || STATUS.sold}</p>` : reach ? html`<p class="wc__st wc__st--want">희망 가격 도달</p>` : ''}
          <h3>${go ? html`<a class="wc__go" href="${go}">${v.model}${I.next}</a>` : v ? v.model : r.name}${v?.trim ? html`<small>${v.trim}</small>` : ''}</h3>
          ${v && st !== 'gone' ? html`<p class="wc__price">${diff < 0 ? html`<s><span class="sr">담을 때 가격 </span>${num(r.was)}</s>` : ''}<b>${man(v.price)}</b>${diff ? html`<em class="${diff < 0 ? 'is-down' : 'is-up'}">${diff < 0 ? I.down : I.up}<span class="sr">${diff < 0 ? '인하' : '상승'} </span>${short(Math.abs(diff))}</em>` : ''}</p>` : ''}
          ${meta ? html`<p class="wc__meta">${meta}</p>` : ''}
          ${opt.length && st !== 'gone' ? html`<p class="wc__opt">${opt.join(' · ')}</p>` : ''}
        </div>
        ${edit ? '' : html`<div class="wc__side"><button type="button" class="wc__heart" data-wx="${r.id}" aria-label="${r.name} 관심 해제">${I.heart}</button>${st === 'gone' ? '' : st === 'sold'
          ? html`<a class="wc__act" href="${to('cars/?model=' + encodeURIComponent(v.model))}">${I.cmp}비슷한 차</a>`
          : html`<a class="wc__act is-main" href="${to('contact/?car=' + r.id)}" data-ev="cta" data-v="wish-car" aria-label="${r.name} ${st === 'contract' ? '대기 문의' : '상담하기'}">${I.chat}${st === 'contract' ? '대기 문의' : '상담'}</a>`}</div>`}
      </div>
      ${!edit && v && r.was > 0 && r.diff && !['sold', 'gone'].includes(st) ? track(r) : ''}
    </article>`;
  }
  /* 가격 추적: 관심 등록 당시 가격 → 지금. 한 줄 + 오른쪽 '이력' 펼치기(세로 공간 절약). 펼치면 실제 기록만으로 계단 그래프 */
  function track(r) {
    const { m, diff, id } = r, on = opened.has(id), h = hist.get(id);
    const t = diff < 0 ? html`<b class="is-down">이후 ${num(-diff)}만원 인하</b>` : html`<b class="is-up">이후 ${num(diff)}만원 인상</b>`;
    const s = on && Array.isArray(h) ? sinceSteps(m, r.v, h) : null;
    return html`<div class="wt"><p class="wt__l"><span>${m.fill ? `${mdText(m.t)}부터 추적` : `관심 등록 당시 ${num(r.was)}만원`}</span>${t}</p>
      <button type="button" class="wt__tg" data-wph="${id}" aria-expanded="${on}">가격 변동 이력${I.chev}</button></div>
      ${on ? html`<div class="wt__p">${!Array.isArray(h) ? html`<div class="wt__sk" aria-busy="true"></div>` : s ? stepChart(s) : ''}
        <div class="wt__acts">${SHOW.want ? html`<button type="button" data-walert1="${id}">${I.bell}가격 변동 알림</button>` : ''}${Array.isArray(h) && h.length ? html`<button type="button" data-wall1="${id}">전체 이력 ${h.length}건</button>` : ''}</div></div>` : ''}`;
  }
  async function openHist(id) {
    if (opened.has(id)) { opened.delete(id); return draw(); }
    opened.add(id); draw(); trackEv('favorite_price_history_view', id);
    if (!hist.has(id)) { const h = configured ? await S.getPriceHistory(id).catch(() => []) : []; hist.set(id, h.map(x => ({ from: x.from, to: x.to, at: x.at }))); draw(); }
  }
  const trackEv = (v, id) => track_('cta', { page: 'wish', v, ...(id ? { vid: id } : {}) });
  function fullHist(id) {
    const h = hist.get(id) || [], v = carOf(id);
    sheet('전체 가격 변동 이력', b => set(b, html`<dl class="wsh__rows">${h.map(x => html`<div><dt>${dt(x.at)}</dt><dd>${num(x.from)} → <b>${num(x.to)}</b>만원<em class="${x.to < x.from ? 'is-down' : 'is-up'}">${x.to < x.from ? '−' : '+'}${num(Math.abs(x.to - x.from))}</em></dd></div>`)}${v ? html`<div class="is-sum"><dt>현재</dt><dd><b>${num(v.price)}만원</b></dd></div>` : ''}</dl><p class="wsh__note">판매 가격을 바꿀 때 자동으로 기록한 값만 보여 드려요.</p>`));
  }
  // 가격 변동 알림: 이 차만 담은 희망 가격 시트(온라인 접수가 켜져 있으면 문자 알림 신청)
  function alertOne(id) { trackEv('favorite_price_alert_request', id); alertFlow([id]); }
  /* 함께 볼 만한 차량: 관심차량마다 같은 모델·비슷한 가격·같은 구매 목적 점수가 높은 차를 번갈아 모은다. 이미 담은 차와 판매 완료는 뺀다 */
  function also(list) {
    const pool = listed.filter(c => canFeature(c) && !wish.has(c.id)), per = list.filter(r => r.v).map(r => relatedCars(r.v, pool)), out = [];
    for (let i = 0; i < 8 && out.length < 8; i++) for (const l of per) if (l[i] && !out.includes(l[i]) && out.length < 8) out.push(l[i]);
    return out;
  }
  function draw() {
    if (!loaded) { set(el, html`<section class="wv"><div class="wv__head"><h1>관심차량</h1></div><div class="wv__list" aria-busy="true">${[1, 2].map(() => html`<div class="wc wc--skel"></div>`)}</div></section>`); load().then(draw); return; }
    const all = rows(), n = all.length, cnt = { all: n, chg: all.filter(r => r.diff).length, down: all.filter(r => r.diff < 0).length, sold: all.filter(r => ['sold', 'gone'].includes(r.st)).length };
    if (!cnt[filter]) filter = 'all';
    // 0건 필터는 눌러도 반응이 없으니 보이지 않는다. 고를 것이 '전체'뿐이면 줄 자체를 숨긴다
    const flt = n > 1 ? Object.entries(FILTERS).filter(([k]) => k === 'all' || cnt[k]) : [];
    const list = filter === 'all' ? all : all.filter(r => filter === 'chg' ? r.diff : filter === 'down' ? r.diff < 0 : ['sold', 'gone'].includes(r.st)), live = all.filter(r => r.v && r.st !== 'sold' && r.st !== 'gone'), more = n ? also(all) : [], al = alertGet();
    if (failed) return set(el, html`<section class="wv"><div class="empty" role="alert"><b>차량 정보를 불러오지 못했습니다</b>인터넷 연결을 확인해 주세요.<br><button type="button" data-reload>다시 시도</button></div></section>`);
    if (!n) { edit = false; return set(el, html`<section class="wv wv--empty"><span class="wv__eh">${I.heart}</span><p>아직 관심차량이 없습니다.</p><button class="btn btn--light" type="button" data-reset>매물 둘러보기</button></section>`); }
    picked = new Set([...picked].filter(id => wish.has(id)));
    set(el, html`<section class="wv ${edit ? 'is-edit' : ''}"><div class="wv__main">
      <div class="wv__head"><h1>관심차량 <b>${n}</b>대</h1>
        ${edit ? '' : html`<button type="button" class="wv__hb ${sort === 'saved' ? '' : 'is-on'}" data-wsort aria-haspopup="dialog" aria-label="정렬: ${SORTS[sort]}">${I.sort}<span>${sort === 'saved' ? '정렬' : SORTS[sort]}</span></button>`}
        <button type="button" class="wv__hb wv__edit ${edit ? 'is-on' : ''}" data-wedit aria-pressed="${edit}">${edit ? '완료' : html`${I.pen}<span>편집</span>`}</button></div>
      ${SHOW.want && !edit && !demo && !cached() ? html`<button type="button" class="wv__join" data-wjoin>${I.bell}<span><b>가격이 내려가면 알려 드릴까요?</b><small>기기를 바꿔도 그대로 남아요</small></span><em>알림 받기</em></button>` : ''}
      ${flt.length > 1 && !edit ? html`<div class="wv__flt wv__flt--${flt.length}" role="tablist">${flt.map(([k, l]) => html`<button type="button" role="tab" data-wflt="${k}" aria-selected="${k === filter}">${l}<b>${cnt[k]}</b></button>`)}</div>` : ''}
      <div class="wv__tools ${live.length && !edit && SHOW.want ? 'wv__tools--3' : ''}"><button type="button" data-wcmp>${I.cmp}<span>차량 비교</span></button>${SHOW.want ? html`<button type="button" data-walert>${I.bell}<span>희망 가격</span></button>` : ''}${live.length && !edit ? html`<button type="button" class="wv__askbtn" data-wask aria-label="어떤 차량이 더 좋을까요? 대표에게 물어보기">${I.chat}<span>대표에게 묻기</span></button>` : ''}</div>
      <div class="wv__list">${list.map(card)}</div>
      ${live.length && !edit ? html`<div class="wv__ask"><button type="button" class="wv__share" data-wshare>${I.share}관심차량 공유</button></div>` : ''}</div>
      ${more.length && !edit ? html`<section class="wv__more"><h2>함께 볼 만한 차량</h2><ul>${more.slice(0, 4).map(c => html`<li><a href="${to('car/?id=' + c.id)}"><span class="wv__mimg">${pic(c)}</span><b>${c.model}</b><small>${c.trim || ''}</small><em>${man(c.price)}</em></a></li>`)}</ul></section>` : ''}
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
    pickSheet({ title: '비교할 차량', cars, sel: new Set(cars.slice(0, 2).map(v => v.id)), min: 2, max: matchMedia('(max-width:600px)').matches ? 2 : 3, act: k => k < 2 ? '2대 이상 골라 주세요' : `${k}대 비교하기`, go: open });
  }
  function shareFlow() {
    const cars = rows().filter(r => r.v && r.st !== 'gone').map(r => r.v);
    const go = ids => { track_('share', { page: 'wish', n: ids.length }); shareLink('관심차량', `${to('compare/')}?ids=${ids.join(',')}&view=list`); };
    pickSheet({ title: '관심차량 공유', cars, sel: new Set(cars.map(v => v.id)), act: k => k ? `${k}대 공유하기` : '차량을 골라 주세요', go });
  }
  /* 가격 알림: 가격 인하·희망 가격 도달 알림 신청. 희망 가격은 이 기기에 두고, 희망 가격에 닿으면 이 화면에 표시한다.
     휴대폰 알림(무료 푸시)을 쓸 수 있으면 이 기기의 알림 토큰만 서버(pushAlerts)에 등록해 가격이 내려가면 알린다. 연락처는 받지 않는다 */
  async function alertFlow(only) {
    const { pushState, subscribeAlerts } = await import('./push.js'), ps = pushState();
    const cars = liveCars().filter(v => !only || only.includes(v.id)), meta = wishMeta.all(), a = { ...alertGet() }, want = Object.fromEntries(cars.map(v => [v.id, meta[v.id]?.want || '']));
    let agree = !!a.on, busy = false;
    sheet(only ? '가격 변동 알림' : '희망 가격', body => set(body, html`
      <p class="wsh__hint">${ps === 'ok' ? '가격이 내려가면 휴대폰 알림으로 알려 드려요. 희망 가격을 적으면 그 가격에 닿을 때 알려 드려요.' : '희망 가격에 닿으면 이 화면에 표시해 드려요.'}</p>
      ${cars.length ? html`<ul class="wsh__want">${cars.map(v => html`<li><span><b>${fullName(v)}</b><small>지금 ${man(v.price)}</small></span><label><span class="sr">${fullName(v)} 희망 가격</span><input type="number" inputmode="numeric" min="0" step="10" placeholder="희망 가격" value="${want[v.id]}" data-want="${v.id}"><i>만원</i></label></li>`)}</ul>` : ''}
      <button type="button" class="wsh__agree" role="checkbox" aria-checked="${agree}" data-agree><i>${I.check}</i>${ps === 'ok' ? '휴대폰 알림을 받을게요' : '가격 알림 수신에 동의합니다'}</button>
      <p class="wsh__note">${ps === 'ok' ? '가격이 내려갈 때 최대 3번, 희망 가격에 닿으면 마지막으로 알려 드려요. 이름·연락처는 받지 않아요.' : ps === 'install' ? 'iPhone은 Safari 공유 버튼 › 홈 화면에 추가로 PARTNERS 앱을 설치하면 휴대폰 알림을 받을 수 있어요. 지금은 이 화면에 표시해 드려요.' : '희망 가격에 닿으면 관심차량 화면에 표시됩니다.'}</p>
      <div class="wsh__foot wsh__foot--col"><button class="btn btn--light" type="button" data-asave ${agree ? '' : raw('disabled')}>알림 신청</button>${a.on ? html`<button class="btn btn--line" type="button" data-aoff>알림 해제</button>` : ''}</div>`),
    async (e, { redraw, close }) => {
      if (e.target.closest('[data-agree]')) { agree = !agree; return redraw(); }
      if (e.target.closest('[data-asave]') && !busy) {
        const m = wishMeta.all(); for (const [id, x] of Object.entries(want)) if (m[id]) { const w = Math.round(+x); if (w > 0) m[id].want = w; else delete m[id].want; }
        let pushed = false;
        if (ps === 'ok' && cars.length) {
          busy = true;
          try { await subscribeAlerts(cars.map(v => ({ kind: 'price', vehicleId: v.id, vehicleName: fullName(v).slice(0, 80), ...(m[v.id]?.want > 0 ? { want: m[v.id].want } : {}) }))); pushed = true; }
          catch (err) { console.error(err); toast(err.message?.includes('허용') ? err.message : '휴대폰 알림을 켜지 못했어요. 이 화면 표시로 알려 드릴게요'); }
          busy = false;
        }
        wishMeta.save(m); alertSet({ on: true, at: Date.now(), ...(pushed ? { push: true } : {}) }); track_('cta', { page: 'wish', v: 'alert' }); toast(pushed ? '가격이 내려가면 휴대폰 알림으로 알려 드릴게요' : '가격 알림을 신청했습니다'); close(); draw();
      }
      if (e.target.closest('[data-aoff]')) { alertSet({ on: false, at: Date.now() }); toast(a.push ? '이 화면 표시를 껐어요. 휴대폰 알림은 휴대폰 설정에서 끌 수 있어요' : '가격 알림을 해제했습니다'); close(); draw(); }
    }).d.addEventListener('input', e => { const id = e.target.dataset.want; if (id) want[id] = e.target.value.replace(/\D/g, '').slice(0, 6); });
  }


  // 정렬: 기기 기본 선택창 대신 화면 테마의 아래 선택창. 고르면 바로 적용하고 닫는다
  const sortSheet = () => sheet('정렬', b => set(b, html`<div class="wsh__sort" role="radiogroup" aria-label="정렬">${Object.entries(SORTS).map(([k, l]) => html`<button type="button" role="radio" data-so="${k}" aria-checked="${k === sort}">${l}<i>${I.check}</i></button>`)}</div>`),
    (e, { close }) => { const b = e.target.closest('[data-so]'); if (!b) return; sort = b.dataset.so; close(); draw(); });
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.wph) return openHist(d.wph);
    if ('wjoin' in d) return joinSheet();
    if (d.wflt) { filter = d.wflt; return draw(); }
    if ('wsort' in d) return sortSheet();
    if (d.walert1) return alertOne(d.walert1);
    if (d.wall1) return fullHist(d.wall1);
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
  /* 로그인 시트(v4.10): 담기·비교·상담은 지금처럼 로그인 없이. 로그인하면 알림을 받고 기기를 바꿔도 목록이 남는다.
     간편 로그인은 처음 한 번 휴대전화 확인이 MEMBERS 화면에 있어서, 로그인 뒤 그 화면을 거쳐 여기로 돌아온다(pc.ret). 돌아오면 바로 알림 신청 */
  async function joinSheet() {
    track_('cta', { page: 'wish', v: 'join' });
    const c = await import('../pages/club.js'), inApp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|; wv\)/.test(navigator.userAgent);
    const ret = () => { try { sessionStorage.setItem('pc.ret', location.href); sessionStorage.setItem('pc.walert', '1'); } catch { /* */ } };
    sheet('관심차량을 계정에 저장', b => set(b, html`<p class="wsh__note wj__sub">처음 한 번만 휴대폰을 확인해요</p>
      <ul class="wj__list"><li>${I.check}가격 인하·판매 완료 알림</li><li>${I.check}원하는 모델 입고 알림</li><li>${I.check}휴대폰·브라우저를 바꿔도 관심차량 유지</li></ul>
      <div class="club__sns"><button type="button" class="club__sso club__sso--kakao" data-jsso="kakao">${c.KAKAO}<span>카카오로 계속하기</span></button>
      ${inApp ? '' : html`<button type="button" class="club__sso club__sso--google" data-jsso="google">${c.GOOGLE}<span>Google로 계속하기</span></button>`}
      <p class="club__err" role="alert"></p><button type="button" class="club__ghost" data-jphone>휴대전화 번호로</button></div>${c.joinNote()}`),
    async (e, { d }) => {
      if (e.target.closest('[data-jphone]')) { ret(); location.href = to('club/#phone'); return; }
      const b = e.target.closest('[data-jsso]'); if (!b || b.disabled) return;
      const M = await import('./member.js'), err = $('.club__err', d); err.textContent = ''; b.disabled = true;
      try { ret(); await M.socialLogin(b.dataset.jsso); location.href = to('club/'); }
      catch (x) { console.error(x); err.textContent = M.socialErr(x); b.disabled = false; }
    });
  }
  // 로그인하고 돌아왔으면 약속한 가격 알림 신청을 바로 연다
  try { if (SHOW.want && cached() && sessionStorage.getItem('pc.walert')) { sessionStorage.removeItem('pc.walert'); setTimeout(() => alertFlow(), 400); } } catch { /* */ }
  return { draw, reset: () => { edit = false; picked.clear(); } };
}
