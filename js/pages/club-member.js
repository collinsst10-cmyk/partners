// MY TESLA: 구매 인증 회원 전용 앱. 독립 4칸 하단 메뉴(MY TESLA·CARE·BENEFITS·MY), 일반 고객용 메뉴는 숨긴다.
// 보여주는 값은 관리자가 확인해 넣은 것(members/{uid}.cars, care 기록, memberCatalog)뿐이다. 없는 값은 칸째 숨기고, 시세·교체 주기를 지어내지 않는다.
import { $, $$, set, html, raw, num, toast, toMs, copyText } from '../core/util.js';
import * as M from '../core/member.js';
import { to } from '../core/site.js';
import { contactLinks } from '../core/detail.js';
import { sheet } from '../core/asksheet.js';
import { I } from './club.js';

const LINEUP = { 'Model S': 'model-s', 'Model 3': 'model-3', 'Model X': 'model-x', 'Model Y': 'model-y' };
const RANK = { 'Model 3': 1, 'Model Y': 2, 'Model S': 3, 'Model X': 4 };
const TABS = [['', 'MY TESLA', 'tesla'], ['care', 'CARE', 'wrench'], ['benefits', 'BENEFITS', 'gift'], ['my', 'MY', 'user']];
const KIND = { tire: '타이어', care: '차량 관리', battery: '배터리', talk: '전용 상담', value: '차량 가치 상담', sell: '내 차 판매', switch: '차량 교체 상담', service: '서비스', benefit: '혜택' };
const STATUS = { new: '접수', doing: '진행 중', booked: '예약 확정', done: '완료', cancel: '취소' };
const CARE_KIND = { tire: '타이어 교체', rotation: '타이어 위치 교환', battery: '배터리 진단', filter: '에어컨 필터', wiper: '와이퍼', brake: '브레이크 점검', etc: '정비' };
const SVC_CAT = { wash: '세차·디테일링', coat: '광택·코팅', goods: '차량용품', partner: '협력 정비·제휴' };
const DAY = 864e5;
const ymd = s => { const t = Date.parse(s); return Number.isFinite(t) ? t : 0; };
const dstr = t => { const d = new Date(t); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; };
const won = n => `${num(n)}만원`;
const carImg = c => c.img || (LINEUP[c.model] ? to(`assets/lineup/${LINEUP[c.model]}.webp?v=2`) : '');
const KEY = 'pc.mycar';

export default async function (root, { home, dealer, st, signOut }) {
  const me = st.doc, uid = st.user.uid, cars = me.cars || [];
  let pick = (() => { try { return localStorage.getItem(KEY); } catch { return ''; } })();
  const car = () => cars.find(c => c.id === pick) || cars[0] || null;
  const D = { care: null, cat: null, req: null, listed: null };
  const need = async k => D[k] ??= await ({
    care: () => M.careRecords(uid).catch(e => (console.error(e), [])),
    cat: () => M.catalog().catch(e => (console.error(e), [])),
    req: () => M.myRequests(uid).catch(e => (console.error(e), [])),
    listed: () => import('../core/public-api.js').then(a => a.getListed()).catch(() => []),
  })[k]();
  const cfg = () => D.cat?.find(x => x.id === 'config') || {};
  const items = kind => (D.cat || []).filter(x => x.kind === kind && x.on === true);

  /* 틀: 회원 헤더 + 회원 전용 하단 메뉴. 일반 고객용 헤더·하단 바는 CSS(.club-member)로 숨긴다 */
  document.documentElement.classList.add('club-member');
  let nav = $('.mnav'); if (!nav) { nav = document.createElement('nav'); nav.className = 'mnav'; nav.setAttribute('aria-label', '회원 메뉴'); document.body.append(nav); }
  set(nav, html`${TABS.map(([k, t, ic]) => html`<a href="#/${k}" data-tab="${k}">${I[ic]}<span>${t}</span></a>`)}`);

  // 탭 첫 화면 왼쪽 위 = 'PARTNERS' 앱 전환 버튼(메인 고객 앱으로). 하위 화면은 뒤로 화살표. 설정 화면에서는 톱니를 뺀다
  const top = (title, back, gear = true) => html`<header class="mtop">${back ? html`<a class="mtop__b" href="${back}" aria-label="뒤로">${I.back}</a><h1 class="mtop__t">${title}</h1>`
    : html`<a class="mtop__home" href="${to('')}" aria-label="PARTNERS 메인으로">${I.apps}<b>PARTNERS</b></a>`}
    <span class="mtop__end"><button type="button" class="mtop__i" data-bell aria-label="알림">${I.bell}</button>${gear ? html`<a class="mtop__i" href="#/my/settings" aria-label="설정">${I.gear}</a>` : html`<i class="mtop__i" aria-hidden="true"></i>`}</span></header>`;
  // 차량 2대 이상: 같은 너비 칸(가로 스크롤 없음)
  const carChips = () => cars.length > 1 ? html`<div class="mchips" role="tablist" aria-label="내 차량" style="--n:${Math.min(cars.length, 3)}">${cars.map(c => html`<button type="button" role="tab" data-car="${c.id}" aria-selected="${c === car()}">${c.model || c.name}${c.year ? ` · ${String(c.year).slice(-2)}` : ''}</button>`)}</div>` : '';
  const btn = (k, t, extra = '') => html`<button type="button" class="mbtn" data-req="${k}" ${raw(extra)}>${t}</button>`;
  const empty = t => html`<p class="mempty">${t}</p>`;
  /* 한 화면 = 한 주제. 화면 안에 들어가면 스크롤 없이, 넘치면 화면 단위로 넘긴다(.mstage 세로 스냅).
     화면은 회원 하단 메뉴 위에서 끝난다(가려지는 내용 없음). 다음 화면이 있으면 맨 아래 작은 화살표 */
  const stage = (pages, sub = '', arrow = true) => { const ps = pages.filter(Boolean); return html`${sub ? html`<div class="msub">${sub}</div>` : ''}<div class="mstage">${ps.map(([id, h], i) => html`<section class="mpg" ${id ? raw(`id="${id}"`) : ''}>${h}${arrow && i < ps.length - 1 ? html`<button type="button" class="mdown" data-down aria-label="다음 화면">${I.down}</button>` : ''}</section>`)}</div>`; };

  // 다음 관리 일정: 관리자가 정한 항목(t), 예정일(due), 기준일(from)만 쓴다
  const nextOf = c => (c?.next || []).filter(n => n.t && ymd(n.due)).sort((a, b) => ymd(a.due) - ymd(b.due));
  const dday = t => { const d = Math.ceil((t - Date.now()) / DAY); return d === 0 ? 'D-Day' : d > 0 ? `D-${d}` : `D+${-d}`; };
  const nextCard = n => {
    const due = ymd(n.due), from = ymd(n.from), p = from && due > from ? Math.min(100, Math.max(0, Math.round((Date.now() - from) / (due - from) * 100))) : null;
    return html`<a class="mnext" href="#/care/maint"><span class="mnext__k">NEXT CARE</span><b>${n.t}</b><span class="mnext__d"><em>${dday(due)}</em>${dstr(due)}</span>
      ${p != null ? html`<i class="mbar" style="--p:${p}%"></i>` : ''}</a>`;
  };
  const recList = list => list.length ? html`<ul class="mrec">${list.map(r => html`<li><b>${r.title || CARE_KIND[r.kind] || '관리'}</b><span>${[cars.length > 1 && cars.find(c => c.id === r.carId)?.model, r.date && dstr(ymd(r.date)), r.km && `${num(r.km)}km`, r.soh && `SOH ${r.soh}%`].filter(Boolean).join(' · ')}</span>${r.note ? html`<small>${r.note}</small>` : ''}</li>`)}</ul>` : '';

  /* 사진과 글이 어울리게: AI가 정한 차 위치(ft·fb)로 사진을 옮겨 차는 머리줄과 차 이름 글자 사이 빈 곳에 두고,
     차 위·아래 배경만 어둡게 사라지게 한다(흐림 채우기 없음). 공간이 모자라면 사진을 줄인다. 화면 크기가 바뀌면 다시 맞춘다 */
  function fitPhoto(box) {
    const ph = $('.mph', box), im = ph && $('img', ph); if (!im) return;
    const go = () => {
      if (!ph.isConnected || !im.naturalWidth) return;
      const W = ph.clientWidth, H = ph.clientHeight, ft = ph.dataset.ft / 100, fb = ph.dataset.fb / 100;
      const hd = $('.mtop', ph).offsetHeight + 4, tx = $('.mph__tx', ph).offsetHeight + 8, band = H - hd - tx;
      // 공간이 남으면 조금 키우고(좌우는 차 바깥 배경만 잘림), 모자라면 줄인다. 차 바닥은 글자 바로 위
      const Hi = W * im.naturalHeight / im.naturalWidth, fill = Math.min(1.3, Math.max(1, (H - tx) / (fb * Hi)));
      let k = Math.min(fill, band / ((fb - ft) * Hi));
      if (!(k > 0)) k = 1;
      const w = W * k, h = w * im.naturalHeight / im.naturalWidth, y = H - tx - fb * h;
      Object.assign(im.style, { width: `${w}px`, height: `${h}px`, left: `${(W - w) / 2}px`, top: `${y}px` });
      im.style.setProperty('--a', `${Math.max(0, ft * 100 - 22)}%`); im.style.setProperty('--b', `${Math.min(100, ft * 100 + 6)}%`);
      im.style.setProperty('--c', `${fb * 100 - 4}%`); im.style.setProperty('--d', `${Math.min(100, fb * 100 + 10)}%`);
      ph.classList.toggle('is-small', k < 1); ph.classList.add('is-fit');
    };
    if (im.complete) go(); else im.addEventListener('load', go, { once: true });
    const ro = new ResizeObserver(go); ro.observe(ph);
  }

  /* MY TESLA: 내 차(한 화면) → MY CAR VALUE → NEXT TESLA */
  async function myTesla(box) {
    const c = car();
    if (!c) return set(box, html`${top()}${stage([['', html`${empty('구매 차량을 연결하고 있습니다. 곧 열립니다.')}<div class="mfoot">${btn('talk', '전용 상담')}</div>`]])}`);
    const since = ymd(c.purchasedAt), stats = [
      since && [`D+${Math.max(0, Math.floor((Date.now() - since) / DAY))}`, '함께한 날'],
      c.year && [`${c.year}`, '연식'],
      c.km != null && c.km !== '' && [`${num(c.km)}`, '구매 당시 km'],
    ].filter(Boolean);
    const svc = [['#/care/tire', '타이어', 'tire'], ['#/care/battery', '배터리', 'battery'], ['#/care/maint', '차량 관리', 'wrench'], ['talk', '전용 상담', 'talk']];
    const n = nextOf(c).find(x => ymd(x.due) >= Date.now() - 30 * DAY);
    // 사진 속 차 위치(ft·fb, 사진 높이 %)는 업무앱이 사진을 올릴 때 AI가 정한 값. 없으면 보통 구도로 본다
    const img = carImg(c), fr = c.ft >= 0 && c.fb <= 100 && c.fb > c.ft ? [c.ft, c.fb] : c.img ? [20, 88] : [30, 80];
    set(box, html`${stage([
      ['', html`<div class="mhero">
        <div class="mph" data-ft="${fr[0]}" data-fb="${fr[1]}">${img ? html`<img src="${img}" alt="${c.name}" decoding="async">` : ''}${top()}
          <div class="mph__tx"><p class="mhero__k">MY TESLA <em>${I.check}VERIFIED</em></p><h2 class="mhero__m">${c.model || c.name}</h2>${c.trim ? html`<p class="mhero__t">${c.trim}</p>` : ''}</div></div>
        ${carChips()}
        ${stats.length ? html`<dl class="mfig">${stats.map(([v, l]) => html`<div><dt>${l}</dt><dd>${v}</dd></div>`)}</dl>` : ''}
        <nav class="mgrid" aria-label="주요 서비스">${svc.map(([h, t, ic]) => h === 'talk' ? html`<button type="button" data-req="talk">${I[ic]}<span>${t}</span></button>` : html`<a href="${h}">${I[ic]}<span>${t}</span></a>`)}</nav>
        ${n ? nextCard(n) : ''}</div>`],
      ['value', valueBlock(c)],
      ['nexttesla', html`<p class="mk">NEXT TESLA</p><h2 class="mh">다음 테슬라</h2><div class="mnt" aria-busy="true"></div><div class="mfoot">${btn('switch', '대차·재구매 상담')}</div>`],
    ])}`);
    fitPhoto(box);
    const L = await need('listed'), box2 = $('.mnt', box); if (!box2) return;
    // 지금 차보다 같은 급 이상 또는 더 새 차. 실제 판매 중인 차만
    const r = RANK[c.model] || 0, pool = L.filter(v => v.id !== c.id && ((RANK[v.model] || 0) > r || ((RANK[v.model] || 0) === r && +v.year > +c.year)))
      .sort((a, b) => (RANK[a.model] || 0) - (RANK[b.model] || 0) || b.year - a.year).slice(0, 4);
    const api = await import('../core/public-api.js'), est = Number(c.tradeEst) > 0 ? +c.tradeEst : 0;
    box2.removeAttribute('aria-busy');
    set(box2, pool.length ? html`<ul class="mcars" style="--r:${Math.ceil(pool.length / 2)}">${pool.map(v => html`<li><a href="${to('car/?id=' + v.id)}">
        ${v.cover ? html`<img src="${api.urls(v.id, v.cover.mid).s}" alt="" loading="lazy">` : html`<i></i>`}<b>${v.model} ${v.trim || ''}</b>
        <span>${v.year ? `${v.year} · ` : ''}${won(v.price)}</span>${est && v.price > est ? html`<em>예상 추가 ${won(v.price - est)}</em>` : ''}</a></li>`)}</ul>
        ${est ? html`<p class="mnote">추가 비용은 내 차 예상 매입가 ${won(est)} 기준이며 실차 확인 후 확정됩니다.</p>` : ''}` : html`<p class="mlead">지금 차보다 한 단계 위 차량이 들어오면 여기에서 먼저 보여 드립니다.</p>`);
  }
  // 시세 자료(관리자 연동 값 value)가 있을 때만 시세·차트. 없으면 상담만
  function valueBlock(c) {
    const v = c.value, ok = v && Number(v.price) > 0 && v.at && v.source;
    const chg = ok && Number(c.price) > 0 ? Math.round((v.price - c.price) / c.price * 1000) / 10 : null;
    const hist = ok ? (v.hist || []).filter(h => ymd(h[0]) && +h[1] > 0) : [];
    let chart = '';
    if (hist.length > 1) {
      const xs = hist.map(h => ymd(h[0])), ys = hist.map(h => +h[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const pt = hist.map((h, i) => `${(xs[i] - x0) / (x1 - x0 || 1) * 300},${90 - (ys[i] - y0) / (y1 - y0 || 1) * 80}`).join(' ');
      chart = html`<svg class="mchart" viewBox="0 -5 300 100" preserveAspectRatio="none" role="img" aria-label="기간별 시세"><polyline points="${pt}"/></svg>`;
    }
    return html`<p class="mk">MY CAR VALUE</p><h2 class="mh">내 차 가치</h2>
      ${ok ? html`<dl class="mstats" style="--n:${chg != null ? 3 : 1}"><div><dt>현재 참고 시세</dt><dd>${won(v.price)}</dd></div>
        ${chg != null ? html`<div><dt>구매 당시</dt><dd>${won(c.price)}</dd></div><div><dt>변동</dt><dd class="${chg < 0 ? 'is-down' : ''}">${chg > 0 ? '+' : ''}${chg}%</dd></div>` : ''}</dl>
        ${chart}<p class="mnote">${dstr(ymd(v.at) || toMs(v.at))} 기준 · ${v.source}${v.cond ? ` · ${v.cond}` : ''}</p>`
        : html`<p class="mlead">내 차, 지금 얼마일까요?<br>대표가 직접 확인해 알려 드립니다.</p>`}
      <div class="mfoot">${btn('value', '차량 가치 상담')}<a class="mbtn mbtn--ghost" href="${to('sell/')}">${I.swap}내 차 판매</a></div>`;
  }

  // 상품·서비스: 줄 전체를 누르면 견적·요청(따로 큰 버튼 없음). 회원가가 있으면 정가에 줄
  const prod = (t, kind) => html`<li><button type="button" class="mprod" data-req="${kind}" data-item="${t.id}" aria-label="${t.name} ${kind === 'tire' ? '견적 요청' : '요청'}">
    <span class="mprod__n">${t.brand ? html`<small>${t.brand}</small>` : ''}<b>${t.name}</b>${t.size ? html`<small>${t.size}</small>` : t.desc ? html`<small>${t.desc}</small>` : ''}</span>
    <span class="mprod__p">${Number(t.memberPrice) > 0 ? html`${Number(t.price) > Number(t.memberPrice) ? html`<s>${num(t.price)}</s>` : ''}<b>${num(t.memberPrice)}<i>원</i></b><em>회원가</em>` : Number(t.price) > 0 ? html`<b>${num(t.price)}<i>원</i></b>` : html`<em>${kind === 'tire' ? '견적' : '요청'}</em>`}</span>${I.next}</button></li>`;

  /* CARE: 차량·탭은 위에 고정, 아래는 탭별 화면(타이어 우선) */
  async function care(box, sub = 'tire') {
    await Promise.all([need('care'), need('cat')]);
    const c = car(), svcs = items('service');
    const tabs = [['tire', '타이어'], ['battery', '배터리'], ['maint', '관리'], ...(svcs.length ? [['extra', '서비스']] : [])];
    if (!tabs.some(t => t[0] === sub)) sub = 'tire';
    const recs = (D.care || []).filter(r => !c || !r.carId || r.carId === c.id);
    let pages;
    if (sub === 'tire') {
      const size = [c?.tire?.front, c?.tire?.rear].filter(Boolean), uniq = [...new Set(size)];
      const fit = uniq.length ? items('tire').filter(t => uniq.includes(String(t.size || '').trim())) : [];
      const tr = recs.filter(r => r.kind === 'tire' || r.kind === 'rotation'), nx = nextOf(c).filter(n => /타이어/.test(n.t));
      pages = [['', html`${uniq.length ? html`<div class="mspec"><span>장착 규격</span><b>${c.tire.front || ''}${c.tire.rear && c.tire.rear !== c.tire.front ? html`<small>앞</small> · ${c.tire.rear}<small>뒤</small>` : ''}</b>${c.tire.at ? html`<em>${dstr(ymd(c.tire.at))} 확인</em>` : ''}</div>`
          : html`<p class="mlead">실제 장착 규격을 확인한 뒤<br>맞는 타이어만 안내합니다.</p>`}
        ${fit.length ? html`<p class="mk2">회원 전용 가격 <small>누르면 견적 요청</small></p><ul class="mlist mlist--prod">${fit.map(t => prod(t, 'tire'))}</ul>` : ''}
        <div class="mfoot">${btn('tire', uniq.length ? '교체 견적·예약 요청' : '규격 확인·견적 요청')}</div>`],
        (tr.length || nx.length) && ['', html`<p class="mk">HISTORY</p><h2 class="mh">교체 일정·기록</h2>${nx.slice(0, 1).map(nextCard)}${recList(tr)}`]];
    } else if (sub === 'battery') {
      const br = recs.filter(r => r.kind === 'battery'), last = br[0] || (c?.battery?.soh ? { soh: c.battery.soh, date: c.battery.at, method: c.battery.method } : null);
      pages = [['', html`${last ? html`<div class="mbat"><span>SOH 배터리 건강도</span><b>${last.soh}<small>%</small></b><em>${[last.date && dstr(ymd(last.date)), last.method].filter(Boolean).join(' · ')}</em><i class="mbar" style="--p:${Math.min(100, +last.soh)}%"></i></div>`
          : html`<p class="mlead">배터리 진단 기록이 생기면<br>여기에 바로 보여 드립니다.</p>`}
        ${c?.warranty ? html`<div class="mspec"><span>확인된 보증</span><b class="is-sm">${c.warranty}</b></div>` : ''}
        <div class="mfoot">${btn('battery', '배터리 점검 상담')}<a class="mlink" href="${to('care/')}">충전·관리 가이드${I.next}</a></div>`],
        br.length > 1 && ['', html`<p class="mk">HISTORY</p><h2 class="mh">진단 기록</h2>${recList(br)}`]];
    } else if (sub === 'maint') {
      const nx = nextOf(c), mr = recs.filter(r => !['tire', 'battery'].includes(r.kind)), odo = me.odo?.[c?.id];
      pages = [['', html`${nx.length ? nx.slice(0, 2).map(nextCard) : html`<p class="mlead">점검 일정을 잡아 드립니다.<br>필요한 관리를 요청해 주세요.</p>`}
        <form class="modo" data-odo><label><span>지금 주행거리${odo?.at ? html` <small>· ${dstr(odo.at)} 입력</small>` : ''}</span><input name="km" type="number" inputmode="numeric" min="0" max="999999" value="${odo?.km ?? ''}" placeholder="${c?.km ? num(c.km) : ''}"></label><button class="mbtn mbtn--ghost">저장</button></form>
        <div class="mfoot">${btn('care', '점검·정비 예약 요청')}</div>`],
        mr.length && ['', html`<p class="mk">HISTORY</p><h2 class="mh">관리 기록</h2>${recList(mr)}`]];
    } else {
      const groups = Object.entries(SVC_CAT).map(([k, t]) => [t, svcs.filter(s => (s.cat || 'partner') === k)]).filter(g => g[1].length);
      pages = [['', html`${groups.map(([t, l]) => html`<p class="mk2">${t}</p><ul class="mlist mlist--prod">${l.map(s => prod(s, 'service'))}</ul>`)}`]];
    }
    set(box, html`${top('CARE')}${stage(pages, html`${carChips()}<nav class="mtabs" role="tablist" style="--n:${tabs.length}">${tabs.map(([k, t]) => html`<a href="#/care/${k}" role="tab" aria-selected="${k === sub}">${t}</a>`)}</nav>`)}`);
  }

  /* BENEFITS(아래 화살표 없음: 지인 소개는 타일로 연다): 멤버십 카드 → 대표 혜택(매입 우대) 한 줄 → 나머지 혜택은 같은 크기 타일 2칸 → 지인 소개 화면. 관리자가 켠 것만 */
  async function benefits(box, sub) {
    await need('cat');
    const y = new Date(toMs(me.verifiedAt) || Date.now()).getFullYear(), bs = items('benefit'), tires = items('tire').filter(t => Number(t.memberPrice) > 0), c = cfg();
    const link = me.refCode ? `${to('')}?ref=${me.refCode}` : '';
    // 혜택 칸: 아이콘 없이 번호·이름·한 줄 설명(글자와 얇은 선만). 칸 전체가 버튼, 신청할 수 있으면 '신청'
    const cell = ([attr, name, desc, tag], i) => { const inner = html`<i>${String(i + 1).padStart(2, '0')}</i><b>${name}</b>${desc ? html`<small>${desc}</small>` : ''}${tag ? html`<em>${tag}</em>` : ''}`;
      return html`<li>${attr.href ? html`<a href="${attr.href}">${inner}</a>` : attr.req ? html`<button type="button" data-req="${attr.req}" ${attr.item ? raw(`data-item="${attr.item}"`) : ''}>${inner}</button>` : html`<div>${inner}</div>`}</li>`; };
    const cells = [
      ...bs.map(b => [b.req ? { req: 'benefit', item: b.id } : {}, b.name, b.desc, b.req ? '신청' : '']),
      tires.length && [{ href: '#/care/tire' }, '회원 타이어 가격', `규격에 맞는 ${tires.length}개 제품`, ''],
      c.referOn && link && [{ href: '#/benefits/refer' }, '지인 소개', '계약되면 감사 혜택', ''],
      [{ req: 'talk' }, '대표 직통 상담', '회원 요청을 먼저 확인', ''],
    ].filter(Boolean), cols = cells.length % 3 === 0 ? 3 : cells.length <= 4 ? 2 : 3;
    const nm = String(me.name || 'MEMBER'), latin = /^[\x20-\x7e]+$/.test(nm);
    set(box, html`${top('BENEFITS')}${stage([
      ['', html`<div class="mcard"><span class="mcard__c">${I.tesla}OWNERS CLUB</span><i class="mcard__chip" aria-hidden="true"></i>
        <b class="mcard__n ${latin ? 'is-en' : ''}">${latin ? nm.toUpperCase() : nm}</b>
        <span class="mcard__f"><span>${me.memberNo || ''}</span><span>SINCE ${y}</span></span></div>
      ${c.sellText ? html`<a class="mfeat" href="${to('sell/')}"><span class="mfeat__k">MEMBER ONLY</span><b>회원 매입 우대</b><small>${c.sellText}</small></a>` : ''}
      <ul class="mtiles" style="--n:${cols}">${cells.map(cell)}</ul>`],
      c.referOn && link && ['refer', html`<p class="mk">REFER</p><h2 class="mh">지인 소개</h2>${c.referText ? html`<p class="mlead">${c.referText}</p>` : ''}
        <button type="button" class="mref__l" data-copy="${link}"><span>${link.replace(/^https?:\/\//, '')}</span><em>복사</em></button>
        <p class="mnote">소개받은 분이 상담·계약하면 대표가 확인 후 혜택을 드립니다.</p>
        <div class="mfoot"><button type="button" class="mbtn" data-share="${link}">${I.share}소개 링크 보내기</button></div>`],
    ], '', false)}`);
    if (sub === 'refer') $('#refer', box)?.scrollIntoView();
  }

  /* MY: 회원 정보·차량·서류·기록·요청 이력. 설정(알림·로그아웃)은 톱니 버튼 */
  async function my(box, sub) {
    const [recs, reqs] = await Promise.all([need('care'), need('req')]);
    const docs = (me.docs || []), uses = reqs.filter(r => ['benefit', 'service', 'tire'].includes(r.kind) && r.status === 'done');
    const row = (h, t, s) => html`<li><a href="${h}"><span><b>${t}</b></span>${s ? html`<em class="mcnt">${s}</em>` : ''}${I.next}</a></li>`;
    let body;
    if (sub === 'docs') body = docs.length ? html`<ul class="mlist">${docs.map((d, i) => html`<li><button type="button" data-doc="${i}">${I.doc}<span><b>${d.name}</b><small>${[cars.find(c => c.id === d.carId)?.name, d.at && dstr(toMs(d.at) || ymd(d.at))].filter(Boolean).join(' · ')}</small></span>${I.next}</button></li>`)}</ul>`
      : html`${empty('등록된 서류가 없습니다.')}<div class="mfoot">${btn('talk', '서류 요청하기')}</div>`;
    else if (sub === 'history') body = reqs.length ? html`<ul class="mrec">${reqs.map(r => html`<li><b>${KIND[r.kind] || '요청'}${r.itemName ? ` · ${r.itemName}` : ''}</b><span>${dstr(toMs(r.at))} · <em class="mst mst--${r.status}">${STATUS[r.status] || '접수'}</em></span>${r.reply ? html`<small>${r.reply}</small>` : ''}</li>`)}</ul>` : empty('아직 요청이 없습니다.');
    else if (sub === 'records') body = recs.length ? recList(recs) : empty('관리 기록이 생기면 여기에 쌓입니다.');
    else if (sub === 'settings') {
      // 설정: 회원 카드 → 알림 → 계정 → PARTNERS(메인·사업자 정보·개인정보) → 로그아웃(작게, 맨 아래)
      const ph = String(st.user.phone || '').replace(/^\+?82/, '0'), login = ph ? `휴대전화 ${ph.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3')}` : st.user.id ? `ID ${st.user.id}` : '';
      const since = toMs(me.verifiedAt);
      body = html`<div class="mpf">${I.tesla}<span><b>${me.name ? `${me.name} 님` : 'MEMBERS'}</b><small>${[me.memberNo, since && `${dstr(since)} 인증`].filter(Boolean).join(' · ')}</small></span><em>VERIFIED</em></div>
        <p class="mgl">알림</p><ul class="mlist"><li><label class="mtog"><span><b>관리 일정 알림</b><small>점검 7일 전·하루 전에 알려 드립니다</small></span><input type="checkbox" data-notify ${me.notify ? 'checked' : ''}></label></li></ul>
        ${login ? html`<p class="mgl">계정</p><ul class="mlist"><li><div class="mkv"><b>로그인</b><em>${login}</em></div></li></ul>` : ''}
        <p class="mgl">PARTNERS</p><ul class="mlist"><li><a href="${to('')}"><span><b>PARTNERS 메인으로</b></span>${I.next}</a></li><li><button type="button" data-info><span><b>사업자 정보</b></span>${I.next}</button></li><li><a href="${to('privacy/')}"><span><b>개인정보 처리방침</b></span>${I.next}</a></li></ul>
        <button type="button" class="mout" data-out>로그아웃</button>`;
    }
    else body = html`<div class="mme"><b>${me.name || ''}</b><span>${(st.user.phone || st.user.id || '').replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3')}${me.memberNo ? html` · <em>${me.memberNo}</em>` : ''}</span></div>
      <p class="mk2">내 차량</p><ul class="mlist">${cars.map(c => html`<li><button type="button" data-car="${c.id}" aria-pressed="${c === car()}">${carImg(c) ? html`<img src="${carImg(c)}" alt="">` : ''}<span><b>${c.name}</b><small>${[c.purchasedAt && `구매 ${dstr(ymd(c.purchasedAt))}`, c.deliveredAt && `출고 ${dstr(ymd(c.deliveredAt))}`].filter(Boolean).join(' · ') || c.stockNo || ''}</small></span>${c === car() ? I.check : ''}</button></li>`)}</ul>
      <ul class="mlist">${row('#/my/docs', '내 차량 서류', docs.length ? `${docs.length}` : '')}${row('#/my/records', '정비·관리 기록', recs.length ? `${recs.length}` : '')}${row('#/my/history', uses.length ? '상담·예약·혜택 이력' : '상담·예약 이력', reqs.length ? `${reqs.length}` : '')}</ul>`;
    const T = { docs: '내 차량 서류', history: '상담·예약 이력', records: '정비·관리 기록', settings: '설정' };
    set(box, html`${sub && T[sub] ? top(T[sub], '#/my', sub !== 'settings') : top('MY')}${stage([['', body]])}`);
  }

  /* 요청 시트: 전용 상담·견적·예약. 전화·카카오톡이 있으면 함께 */
  async function ask(kind, itemId) {
    await need('cat'); const c = car(), it = itemId ? (D.cat || []).find(x => x.id === itemId) : null, cl = contactLinks(dealer, home);
    const title = it ? `${it.name}` : KIND[kind];
    const ph = { tire: '희망 날짜·시간, 궁금한 점', care: '필요한 점검, 희망 날짜', battery: '궁금한 점, 증상', talk: '편하게 남겨 주세요', value: '현재 주행거리, 상태', switch: '관심 모델·예산', service: '희망 날짜, 요청 사항', benefit: '요청 사항' }[kind] || '';
    sheet(title, b => set(b, html`<form class="mask" novalidate>${c ? html`<p class="mnote">${c.name}${c.year ? ` · ${c.year}` : ''}</p>` : ''}
      <textarea name="note" rows="3" maxlength="300" placeholder="${ph}"></textarea>
      <button class="mbtn">${kind === 'talk' ? '대표에게 보내기' : '요청 보내기'}</button>
      ${cl.tel || cl.kakao ? html`<div class="mrow">${cl.tel ? html`<a class="mbtn mbtn--ghost" href="${cl.tel}">전화</a>` : ''}${cl.kakao ? html`<a class="mbtn mbtn--ghost" href="${cl.kakao}" target="_blank" rel="noopener">카카오톡</a>` : ''}</div>` : ''}</form>`),
    async (e, { close, d }) => {
      if (!e.target.closest('.mask .mbtn:not(a)')) return; e.preventDefault();
      const f = $('.mask', d), b = $('.mbtn', f); b.disabled = true;
      try { await M.request(me, { kind, carId: c?.id, carName: c?.name, itemId: it?.id, itemName: it?.name, note: f.note.value.trim() }); D.req = null; close(); toast('요청했습니다. 대표가 곧 연락드립니다'); }
      catch (x) { console.error(x); b.disabled = false; toast('보내지 못했습니다. 잠시 후 다시 시도해 주세요', 'bad'); }
    });
  }
  // 알림: 다가오는 관리 일정(30일 안)과 답이 달린 요청. 실시간 푸시는 아직 없다
  async function bell() {
    const reqs = await need('req'), soon = cars.flatMap(c => nextOf(c).filter(n => Math.abs(ymd(n.due) - Date.now()) < 30 * DAY).map(n => ({ ...n, c })));
    const ans = reqs.filter(r => r.status !== 'new').slice(0, 5);
    sheet('알림', b => set(b, soon.length || ans.length ? html`<ul class="mrec">${soon.map(n => html`<li><b>${n.t} ${dday(ymd(n.due))}</b><span>${n.c.model || n.c.name} · ${dstr(ymd(n.due))}</span></li>`)}
      ${ans.map(r => html`<li><b>${KIND[r.kind] || '요청'} · ${STATUS[r.status] || ''}</b><span>${dstr(toMs(r.at))}</span>${r.reply ? html`<small>${r.reply}</small>` : ''}</li>`)}</ul>` : empty('새 알림이 없습니다.')));
  }

  /* 화면 이동 */
  async function route() {
    const [k = '', sub] = location.hash.replace(/^#\/?/, '').split('/');
    const tab = TABS.some(t => t[0] === k) ? k : '';
    $$('a', nav).forEach(a => a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    const box = document.createElement('div'); box.className = 'mview is-in';
    set(root, ''); root.append(box); scrollTo(0, 0);
    try { await ({ '': myTesla, care, benefits, my })[tab](box, sub); }
    catch (e) { console.error(e); set(box, html`${top()}${empty('불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')}`); }
    requestAnimationFrame(() => box.classList.remove('is-in'));
  }
  if (root._mc) removeEventListener('hashchange', root._mc);
  root._mc = route; addEventListener('hashchange', route);

  root.onclick = async e => {
    const t = e.target;
    const r = t.closest('[data-req]'); if (r) return ask(r.dataset.req, r.dataset.item);
    const c = t.closest('[data-car]'); if (c) { pick = c.dataset.car; try { localStorage.setItem(KEY, pick); } catch {} return route(); }
    const dn = t.closest('[data-down]'); if (dn) return dn.closest('.mpg')?.nextElementSibling?.scrollIntoView({ behavior: 'smooth' });
    if (t.closest('[data-bell]')) return bell();
    if (t.closest('[data-out]')) { removeEventListener('hashchange', route); nav.remove(); location.hash = ''; return signOut(); }
    const d = t.closest('[data-doc]'); if (d) {
      const w = window.open('', '_blank');
      try { const u = await M.docUrl(me.docs[+d.dataset.doc].path); if (w) w.location.href = u; else location.href = u; } catch (x) { console.error(x); w?.close(); toast('서류를 열지 못했습니다', 'bad'); }
      return;
    }
    const sh = t.closest('[data-share]'); if (sh) { const u = sh.dataset.share; if (navigator.share) navigator.share({ title: 'PARTNERS', text: '테슬라 중고차, PARTNERS에서 만나 보세요.', url: u }).catch(() => {}); else { await copyText(u); toast('링크를 복사했습니다'); } return; }
    const cp = t.closest('[data-copy]'); if (cp) { await copyText(cp.dataset.copy); toast('링크를 복사했습니다'); }
  };
  root.onchange = async e => {
    if (!e.target.matches('[data-notify]')) return;
    const on = e.target.checked, P = await import('../core/push.js');
    // 켜면 이 기기 알림 토큰도 함께 저장(무료 푸시). 받을 수 없는 기기면 동의만 저장하고 이유를 알린다
    let tok = '', why = '';
    if (on) { if (P.pushState() === 'install') why = '홈 화면에 앱을 설치하면 휴대폰 알림을 받을 수 있어요'; else try { tok = await P.deviceToken(); } catch (x) { why = x.message; } }
    try { await M.setMine({ notify: on, ...(tok ? { pushToken: tok } : {}) }); me.notify = on; if (tok) me.pushToken = tok; toast(!on ? '알림을 끕니다' : why || '점검 7일 전·하루 전에 알려 드립니다', why ? 'bad' : undefined); } catch (x) { console.error(x); e.target.checked = !on; toast('바꾸지 못했습니다', 'bad'); }
  };
  root.onsubmit = async e => {
    if (!e.target.matches('[data-odo]')) return; e.preventDefault();
    const v = Math.round(+e.target.km.value), c = car(); if (!c || !(v > 0)) return toast('주행거리를 입력해 주세요');
    const odo = { ...(me.odo || {}), [c.id]: { km: v, at: Date.now() } };
    try { await M.setMine({ odo }); me.odo = odo; toast('저장했습니다'); route(); } catch (x) { console.error(x); toast('저장하지 못했습니다', 'bad'); }
  };
  await route();
  // 알림에 동의했고 이 기기에서 이미 허용돼 있으면 토큰을 조용히 맞춘다(기기 변경·토큰 갱신)
  if (me.notify) import('../core/push.js').then(P => P.deviceToken(true)).then(t => t && t !== me.pushToken && M.setMine({ pushToken: t }).then(() => { me.pushToken = t; })).catch(() => {});
}
