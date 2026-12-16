// 회원 NEWS: ① 오늘의 소식(큰 사진 + 제목) + 다음 소식 2개 → ② 내 차도 FSD 될까(한국 현황) → ③ FSD 발전 과정 → ④ 지난 소식
// 소식은 서버가 매일 아침 모아 짧게 정리한 것(teslaNews/feed). 누르면 원문(출처) 새 창. 기사 본문·사진은 쓰지 않고, 사진은 주제별 자체 이미지다(assets/news)
import { html } from '../core/util.js';
import { to } from '../core/site.js';
import * as F from '../core/fsd.js';

// 주제별 사진(자체 이미지, assets/news). 위쪽에 장면이 있고 아래는 어둡게 비어 있어 위 기준으로 자른다
const IMG = { FSD: 'fsd', 업데이트: 'update', 한국: 'korea', 신차: 'car', 충전: 'charge', 회사: 'company' };
const img = tag => to(`assets/news/${IMG[tag] || 'company'}.webp`);
const mmdd = t => { const d = new Date(t); return `${d.getMonth() + 1}.${d.getDate()}`; };
const wrap = (x, cls, body) => x.url ? html`<a class="${cls}" href="${x.url}" target="_blank" rel="noopener">${body}</a>` : html`<div class="${cls}">${body}</div>`;
const meta = x => html`<small class="nw__m"><em>${x.tag}</em>${x.src} · ${mmdd(x.at)}</small>`;
const lead = x => wrap(x, 'nlead', html`<span class="nlead__p"><img src="${img(x.tag)}" alt="" decoding="async"><em>${x.tag}</em></span>
  <b class="nlead__t">${x.t}</b><span class="nlead__s">${x.s}</span><small class="nw__m">${x.src} · ${mmdd(x.at)}</small>`);
const row = x => html`<li>${wrap(x, 'nrow', html`<img src="${img(x.tag)}" alt="" loading="lazy" decoding="async"><span><b>${x.t}</b>${meta(x)}</span>`)}</li>`;

export default async function news({ top, stage, empty, I }) {
  const feed = await F.feed().catch(e => (console.error(e), {})), items = (feed.items || []).slice().sort((a, b) => b.at - a.at);
  const [first, ...rest] = items, next = rest.slice(0, 2), past = rest.slice(2, 8), tl = F.timeline(feed), kr = F.korea(feed), wait = kr.find(k => !k.on);
  return html`${top('NEWS')}${stage([
    ['', html`<p class="mk">TESLA NOW</p>
      ${first ? html`${lead(first)}${next.length ? html`<ul class="nrows">${next.map(row)}</ul>` : ''}` : html`<h2 class="mh">테슬라 소식</h2>${empty('새 소식을 모으고 있어요. 내일 아침에 다시 확인해 주세요.')}`}`],
    ['kr', html`<p class="mk">FSD IN KOREA</p><h2 class="mh">내 차도 FSD 될까</h2>
      <ul class="nkr">${kr.map(k => html`<li class="${k.on ? 'is-on' : ''}"><i>${k.on ? I.check : ''}</i><b>${k.t}</b><em>${k.on ? '사용 가능' : k.s}</em><small>${k.on ? k.s : '국내 승인 검토 중'}</small></li>`)}</ul>
      ${wait ? html`<ol class="nstep"><li class="is-on"><b>특례 신청</b><small>2026.10</small></li><li class="is-on"><b>보완 자료</b><small>2026.12</small></li><li><b>승인</b><small>미정</small></li></ol>` : ''}
      <p class="mnote">내 차 확인: 차대번호 첫 글자가 5·7이면 미국산, L이면 중국산이에요.${wait ? ' 승인 소식이 나오면 이 화면에 바로 반영돼요.' : ''}</p>`],
    ['fsd', html`<p class="mk">FSD JOURNEY</p><h2 class="mh">FSD 발전 과정</h2>
      <ol class="ntl">${tl.map(x => html`<li class="${x.kr ? 'is-kr' : ''}"><i>${x.kr ? 'KR' : x.v || ''}</i><b>${x.t}</b><time>${x.d}</time>${x.x ? html`<small>${x.x}</small>` : ''}</li>`)}</ol>`],
    past.length && ['past', html`<p class="mk">MORE</p><h2 class="mh">지난 소식</h2><ul class="nrows">${past.map(row)}</ul>`],
  ])}`;
}
