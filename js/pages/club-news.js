// 회원 NEWS: ① 오늘의 소식(큰 사진 + 제목) + 다음 소식 2개 → ② 내 차도 FSD 될까(생산지·모델을 누르면 내 차 결과) → ③ FSD 발전 과정(세 시기 한 줄기) → ④ 지난 소식
// 소식은 서버가 매일 아침 모아 짧게 정리한 것(teslaNews/feed). 누르면 앱 안에서 정리된 내용이 아래에서 올라온다(v4.25: 핵심 정리·오너에게는·출처, 원문은 맨 아래 작은 링크). 기사 본문·사진은 쓰지 않고, 사진은 주제별 자체 이미지다(assets/news)
import { $, $$, set, html, raw } from '../core/util.js';
import { to } from '../core/site.js';
import * as F from '../core/fsd.js';
import { sheet } from '../core/asksheet.js';

// 주제별 사진(자체 이미지, assets/news). 위쪽에 장면이 있고 아래는 어둡게 비어 있어 위 기준으로 자른다
const IMG = { FSD: 'fsd', 업데이트: 'update', 한국: 'korea', 신차: 'car', 충전: 'charge', 회사: 'company' };
const img = tag => to(`assets/news/${IMG[tag] || 'company'}.webp`);
const mmdd = t => { const d = new Date(t); return `${d.getMonth() + 1}.${d.getDate()}`; };
const wrap = (x, cls, body) => html`<button type="button" class="${cls}" data-news="${x.id}">${body}</button>`;
// 소식을 누르면: 정리된 내용 한 화면(사진 → 제목 → 요약 → 핵심 정리 → 오너에게는 → 출처·원문 보기). 화면에 그린 소식만 연다
let shown = [];
function read(x) {
  sheet('NEWS', b => set(b, html`<article class="nart"><span class="nart__p"><img src="${img(x.tag)}" alt="" decoding="async"><em>${x.tag}</em></span>
    <h3 class="nart__t">${x.t}</h3><p class="nart__s">${x.s}</p>
    ${x.pts?.length ? html`<p class="nart__k">핵심 정리</p><ul class="nart__pts">${x.pts.map(p => html`<li>${p}</li>`)}</ul>` : ''}
    ${x.own ? html`<p class="nart__own"><b>오너에게는</b>${x.own}</p>` : ''}
    <p class="nart__f"><span>${x.src} · ${mmdd(x.at)}</span>${x.url ? html`<a href="${x.url}" target="_blank" rel="noopener">원문 보기</a>` : ''}</p></article>`)).d.classList.add('wsh--news');
}
if (typeof document !== 'undefined') document.addEventListener('click', e => { const b = e.target.closest?.('[data-news]'), x = b && shown.find(y => y.id === b.dataset.news); if (x) return read(x); const s = e.target.closest?.('[data-sw]'), u = s && sws.find(y => y.v === s.dataset.sw); if (u) readSw(u); });
/* 소프트웨어 업데이트(v4.51): 가장 새 업데이트는 큰 카드(버전·날짜 → 제목 → 달라진 점 3줄 → 받는 차), 이전 것은 한 줄씩. 누르면 쉽게 풀어 쓴 한 화면 */
let sws = [];
const chips = x => x.cars?.length ? html`<span class="swc">${x.cars.map(c => html`<i>${c}</i>`)}</span>` : '';
const swLead = x => html`<button type="button" class="swl" data-sw="${x.v}"><span class="swl__h"><i class="swv">${x.v}</i><time>${x.d}${x.kr ? ' · 한국' : ''}</time></span>
  <b class="swl__t">${x.t}</b><ul class="swp">${(x.pts || []).map(p => html`<li>${p}</li>`)}</ul>${chips(x)}<em class="swl__m">쉽게 보기</em></button>`;
const swRow = x => html`<li><button type="button" class="swr" data-sw="${x.v}"><i class="swv swv--g">${x.v}</i><b>${x.t}</b></button></li>`;
function readSw(x) {
  sheet('SOFTWARE UPDATE', b => set(b, html`<article class="nart nart--sw"><span class="swl__h"><i class="swv">${x.v}</i><time>${x.d}${x.kr ? ' · 한국' : ''}</time></span>
    <h3 class="nart__t">${x.t}</h3>${x.sum ? html`<p class="nart__s">${x.sum}</p>` : ''}
    ${x.more?.length ? html`<p class="nart__k">달라지는 점</p><ul class="swm">${x.more.map(m => html`<li><b>${m.t}</b><span>${m.d}</span></li>`)}</ul>`
      : x.pts?.length ? html`<p class="nart__k">달라지는 점</p><ul class="swp">${x.pts.map(p => html`<li>${p}</li>`)}</ul>` : ''}
    ${x.cars?.length ? html`<p class="nart__k">받는 차</p>${chips(x)}` : ''}
    ${x.own ? html`<p class="nart__own"><b>오너에게는</b>${x.own}</p>` : ''}
    ${x.terms?.length ? html`<dl class="swd">${x.terms.map(m => html`<div><dt>${m.k}</dt><dd>${m.d}</dd></div>`)}</dl>` : ''}
    <p class="nart__f"><span>서로 다른 매체 2곳 이상 확인</span>${x.src?.[0] ? html`<a href="${x.src[0]}" target="_blank" rel="noopener">원문 보기</a>` : ''}</p></article>`)).d.classList.add('wsh--news');
}
const meta = x => html`<small class="nw__m"><em>${x.tag}</em>${x.src} · ${mmdd(x.at)}</small>`;
const lead = x => wrap(x, 'nlead', html`<span class="nlead__p"><img src="${img(x.tag)}" alt="" decoding="async"><em>${x.tag}</em></span>
  <b class="nlead__t">${x.t}</b><span class="nlead__s">${x.s}</span><small class="nw__m">${x.src} · ${mmdd(x.at)}</small>`);
const row = x => html`<li>${wrap(x, 'nrow', html`<img src="${img(x.tag)}" alt="" loading="lazy" decoding="async"><span><b>${x.t}</b>${meta(x)}</span>`)}</li>`;

/* 내 차 바로 확인(v4.33): 생산지·모델을 누르면 결과가 크게. 고른 값은 이 기기에 기억한다. 회원 차량 모델이 있으면 모델은 미리 골라 둔다 */
const PK = 'pc.fsd', C = 339.3; // 고리 둘레(r 54)
let cx = { feed: {}, I: {}, car: '', notify: undefined };
const pick = () => { let p = {}; try { p = JSON.parse(localStorage.getItem(PK) || '{}') || {}; } catch { /* 저장 불가 */ } const m = p.m || (/Model ([S3XY])/.exec(cx.car || '') || [])[1] || ''; return { o: p.o || '', m: p.o === 'cn' && 'SX'.includes(m) ? '' : m }; };
function krView() {
  const { o, m } = pick(), r = F.fit(o, m, cx.feed), done = r.steps?.length || 0, p = r.st === 'on' ? 1 : r.st === 'wait' ? done / (done + 1) : 0;
  return html`<div class="fq__o" role="radiogroup" aria-label="생산지">${[['us', '미국산', '차대번호 5·7로 시작'], ['cn', '중국산', '차대번호 L로 시작']].map(([k, t, d]) => html`<button type="button" role="radio" data-org="${k}" aria-checked="${o === k}"><b>${t}</b><small>${d}</small></button>`)}</div>
    <div class="fq__m" role="radiogroup" aria-label="모델">${['S', '3', 'X', 'Y'].map(k => html`<button type="button" role="radio" data-mdl="${k}" aria-checked="${m === k}" ${o === 'cn' && 'SX'.includes(k) ? raw('disabled') : ''}>${k}</button>`)}</div>
    <div class="fres is-${r.st}"><div class="fring"><svg viewBox="0 0 132 132" aria-hidden="true"><circle cx="66" cy="66" r="54"/><circle class="fring__p" cx="66" cy="66" r="54" style="--o:${(C * (1 - p)).toFixed(1)}"/></svg>
        <i class="fring__d" aria-hidden="true"></i><span class="fring__c">${r.st === 'on' ? html`<em class="fring__ok">${cx.I.check}</em>` : r.st === 'wait' ? html`<b>승인 대기</b><small>${done} / ${done + 1} 단계</small>` : html`<b class="is-q">?</b>`}</span></div>
      ${r.st === 'ask' ? html`<h3>${o ? '모델을 골라 주세요' : '생산지를 골라 주세요'}</h3><p>누르면 내 차 결과를 바로 알려 드려요.</p>`
        : html`<h3>${r.name}</h3>${r.st === 'on' ? html`<p class="fres__s"><em>사용 가능</em> · ${r.since}</p>` : ''}<p>${r.note}</p>`}</div>
    ${r.st === 'wait' ? html`<ol class="nstep" style="--n:${done + 1}">${r.steps.map((x, i) => html`<li class="is-on${i === done - 1 ? ' is-now' : ''}" style="--i:${i}"><b>${x.t}</b><small>${x.d}</small></li>`)}<li style="--i:${done}"><b>승인</b><small>미정</small></li></ol>
      ${cx.notify === undefined ? '' : html`<label class="mtog fq__al"><span><b>승인되면 휴대폰 알림 받기</b></span><input type="checkbox" data-notify ${cx.notify ? raw('checked') : ''}></label>`}` : ''}`;
}
/* FSD 발전 과정(v4.33): 세 시기로 묶은 한 줄기. 화면에 들어오면 선이 위에서 아래로 그어지고 항목이 차례로 나타난다(한국 시기부터 금색) */
function journey(tl) {
  const E = F.eras(tl), n = E.reduce((a, e) => a + e.rows.length + 1, 0), last = tl.at(-1); let i = 0, g = 0;
  const body = E.map(e => { if (e.kr) g = i; return html`<li class="ntl__e${e.kr ? ' is-kr' : ''}" style="--i:${i++}">${e.t} · ${e.y}</li>${e.rows.map(x => html`<li class="${[x.kr && 'is-kr', x === last && 'is-now'].filter(Boolean).join(' ')}" style="--i:${i++}"><b>${x.v ? html`<i>${x.v}</i>` : ''}${x.t}</b><time>${x.d}</time>${x === last && x.v ? html`<small>지금 가장 새로운 버전</small>` : ''}</li>`)}`; });
  return html`<ol class="ntl" style="--n:${n};--g:${Math.round((g || n) / n * 100)}%">${body}</ol>`;
}
// 화면 연결: 한 화면이 보일 때 효과를 켜고(.is-on), 생산지·모델을 누르면 결과만 다시 그린다
export function wire(box) {
  const st = $('.mstage', box); if (!st) return;
  st.classList.add('fx'); st.addEventListener('change', e => { if (e.target.matches('[data-notify]')) cx.notify = e.target.checked; });
  if ('IntersectionObserver' in window) { const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('is-on', e.intersectionRatio > .55)), { root: st, threshold: [0, .55] }); $$('.mpg', st).forEach(p => io.observe(p)); }
  else $$('.mpg', st).forEach(p => p.classList.add('is-on'));
  st.addEventListener('click', e => {
    const b = e.target.closest('[data-org],[data-mdl]'); if (!b || b.disabled) return;
    const p = pick(); if (b.dataset.org) p.o = b.dataset.org; else p.m = b.dataset.mdl;
    if (p.o === 'cn' && 'SX'.includes(p.m)) p.m = '';
    try { localStorage.setItem(PK, JSON.stringify(p)); } catch { /* 저장 불가 */ }
    const q = $('.fq', box); if (q) set(q, krView());
  });
}

export default async function news({ top, stage, empty, I, car = '', notify }) {
  const feed = await F.feed().catch(e => (console.error(e), {})), items = (feed.items || []).slice().sort((a, b) => b.at - a.at);
  shown = items; cx = { feed, I, car, notify };
  const [sw1, ...swN] = sws = F.software(feed);
  const [first, ...rest] = items, next = rest.slice(0, 2), past = rest.slice(2, 8), tl = F.timeline(feed);
  return html`${top('NEWS')}${stage([
    ['', html`<p class="mk">TESLA NOW</p>
      ${first ? html`${lead(first)}${next.length ? html`<ul class="nrows">${next.map(row)}</ul>` : ''}` : html`<h2 class="mh">테슬라 소식</h2>${empty('새 소식을 모으고 있어요. 내일 아침에 다시 확인해 주세요.')}`}`],
    ['kr', html`<p class="mk">FSD IN KOREA</p><h2 class="mh">내 차도 FSD 될까</h2><div class="fq">${krView()}</div>`],
    sw1 && ['sw', html`<p class="mk">SOFTWARE UPDATE</p><h2 class="mh">소프트웨어 업데이트</h2>${swLead(sw1)}${swN.length ? html`<ul class="nrows">${swN.slice(0, 3).map(swRow)}</ul>` : ''}`],
    ['fsd', html`<p class="mk">FSD JOURNEY</p><h2 class="mh">FSD 발전 과정</h2>${journey(tl)}`],
    past.length && ['past', html`<p class="mk">MORE</p><h2 class="mh">지난 소식</h2><ul class="nrows">${past.map(row)}</ul>`],
  ])}`;
}

// 일반 회원(v4.19): 회원 HOME의 소식 줄 → 같은 NEWS를 한 화면씩 넘겨 본다(뒤로 화살표 = 회원 HOME). 회원 전용 하단 메뉴는 없다
export const latest = async () => { const f = await F.feed().catch(() => ({})); const x = (f.items || []).slice().sort((a, b) => b.at - a.at)[0]; return x ? { ...x, img: img(x.tag) } : null; };
export async function solo(root, { I, back }) {
  document.documentElement.classList.add('club-member');
  const top = t => html`<header class="mtop"><button type="button" class="mtop__b" data-nback aria-label="뒤로">${I.back}</button><h1 class="mtop__t">${t}</h1></header>`;
  const stage = pages => { const ps = pages.filter(Boolean); return html`<div class="mstage">${ps.map(([id, h], i) => html`<section class="mpg" id="${id || 'top'}">${h}</section>`)}</div>`; };
  const box = document.createElement('div'); box.className = 'mview mview--solo';
  set(root, ''); root.append(box); scrollTo(0, 0);
  set(box, await news({ top, stage, empty: t => html`<p class="mempty">${t}</p>`, I })); wire(box);
  box.onclick = e => { if (e.target.closest('[data-nback]')) return back(); const d = e.target.closest('[data-down]'); if (d) d.closest('.mpg')?.nextElementSibling?.scrollIntoView({ behavior: 'smooth' }); };
}
