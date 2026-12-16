// 회원 NEWS: 한국 FSD 현황 + 최신 소식 3개 → FSD 발전 과정(한 화면 타임라인) → 지난 소식. 소식은 서버가 매일 아침 모아 짧게 정리한 것(teslaNews/feed)
// 소식 줄을 누르면 원문(출처) 새 창. 기사 본문·사진은 보여 주지 않는다
import { html } from '../core/util.js';
import * as F from '../core/fsd.js';

const mmdd = t => { const d = new Date(t); return `${d.getMonth() + 1}.${d.getDate()}`; };
const row = x => { const body = html`<b class="nw__t">${x.t}</b><span class="nw__s">${x.s}</span><small class="nw__m"><em>${x.tag}</em>${x.src} · ${mmdd(x.at)}</small>`;
  return html`<li>${x.url ? html`<a href="${x.url}" target="_blank" rel="noopener">${body}</a>` : html`<div>${body}</div>`}</li>`; };

export default async function news({ top, stage, empty }) {
  const feed = await F.feed().catch(e => (console.error(e), {})), items = (feed.items || []).slice().sort((a, b) => b.at - a.at);
  const now = items.slice(0, 3), past = items.slice(3, 9), tl = F.timeline(feed), last = tl.length - 1;
  const kr = F.korea(feed), wait = kr.find(k => !k.on);
  return html`${top('NEWS')}${stage([
    ['', html`<p class="mk">TESLA NOW</p><h2 class="mh">테슬라 소식</h2>
      <div class="nfsd"><p class="nfsd__k">한국 FSD 지금</p>
        <ul>${kr.map(k => html`<li><span>${k.t}</span><em class="${k.on ? '' : 'is-w'}">${k.on ? `사용 가능 · ${k.s}` : k.s}</em></li>`)}</ul>
        <small>${wait ? '승인 소식이 나오면 이 화면에 바로 반영돼요. ' : ''}차대번호 첫 글자 5·7은 미국산, L은 중국산이에요.</small></div>
      <p class="mk2">LATEST${past.length ? html`<a class="mk2__a" href="#/news/past">지난 소식</a>` : ''}</p>
      ${now.length ? html`<ul class="nw">${now.map(row)}</ul>` : empty('새 소식을 모으고 있어요. 내일 아침에 다시 확인해 주세요.')}`],
    ['fsd', html`<p class="mk">FSD JOURNEY</p><h2 class="mh">FSD 발전 과정</h2>
      <ol class="ntl">${tl.map((x, i) => html`<li class="${[x.kr && 'is-kr', i === last && !wait && 'is-now'].filter(Boolean).join(' ')}"><span class="ntl__d">${x.d}${x.kr ? html`<b>KOREA</b>` : ''}</span>
        <b class="ntl__t">${x.v ? html`<i>${x.v}</i>` : ''}${x.t}</b>${x.x ? html`<small>${x.x}</small>` : ''}</li>`)}
        ${wait ? html`<li class="is-kr is-wait"><span class="ntl__d">NOW<b>KOREA</b></span><b class="ntl__t">${wait.t} ${wait.s}</b></li>` : ''}</ol>`],
    past.length && ['past', html`<p class="mk">MORE</p><h2 class="mh">지난 소식</h2><ul class="nw">${past.map(row)}</ul>`],
  ])}`;
}
