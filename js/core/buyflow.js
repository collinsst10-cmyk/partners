// 차량 상세의 구매 행동 영역: 하단 구매 바, 상담 유형, 신뢰·가격 근거, 공유와 비교
// 상세 컴포넌트(detail.js)가 그린 뒤 필요한 부분만 바꾼다. 요소가 없으면 건너뛴다.
import { $, $$, html, raw, set, num, man, copyText, toast, dateText } from './util.js';
import { fullName } from './model.js';
import { contactLinks, shareLink } from './detail.js';
import { compare, to } from './site.js';
import { track } from './track.js';
import * as S from './suite-api.js';
import { summaryOf } from './report-view.js';

const pageUrl = () => location.href.split('#')[0];

export function enhance(root, { vehicle: v, dealer, home = {}, preview = false }) {
  if (!v) return;
  if (v.status === 'sold') return sold(root, v);
  bar(root, v, dealer, home);
  if (!preview) sections(root, v).catch(e => console.error(e));
}
function sold(root, v) {
  const b = $('.soldbox', root); if (!b || $('[data-want]', b)) return;
  b.insertAdjacentHTML('beforeend', String(html`<p class="soldbox__want"><a class="btn btn--line" data-want href="${to(`contact/?type=want&model=${encodeURIComponent(v.model)}&trim=${encodeURIComponent(v.trim)}`)}">비슷한 차량 추천 요청</a></p>`));
}

/* ---------- 하단 구매 바와 상담 시트 ---------- */
function bar(root, v, dealer, home) {
  const c = contactLinks(dealer, home), form = home.formsOpen === true, wait = v.status === 'contract';
  if (!c.tel && !c.kakao && !form) return;
  const name = fullName(v), wish = $('[data-wish]', root);
  let b = $('.bar', root); if (!b) { b = document.createElement('div'); b.className = 'bar'; root.append(b); }
  $('.sheet', root)?.remove();
  const book = form ? to(`contact/?type=visit&v=${v.id}`) : c.tel;
  set(b, html`<div class="bar__in bf">
    <p><small>${wait ? '계약 진행 중' : '판매 가격'}</small><b>${man(v.price)}</b></p>
    <span class="bf__wish"></span>
    ${wait ? html`<button class="btn btn--main" type="button" data-ask data-cta>대기 문의</button>`
      : html`<button class="btn btn--line" type="button" data-ask data-cta>${c.kakao ? '카카오톡 상담' : '상담'}</button>${book ? html`<a class="btn btn--main" href="${book}" data-book>실차 확인 ${form ? '예약' : '문의'}</a>` : ''}`}
  </div>`);
  if (wish) { wish.classList.add('bar__wish'); $('.bf__wish', b).replaceWith(wish); } else $('.bf__wish', b)?.remove();
  const d = document.createElement('dialog'); d.className = 'sheet sheet--ask'; d.setAttribute('aria-label', '상담');
  const topics = wait ? [['wait', '계약이 취소되면 연락받고 싶어요.'], ['other', '비슷한 다른 차량을 추천받고 싶어요.']] : S.TOPICS;
  set(d, html`<div class="sheet__in"><div class="sheet__h"><h2>무엇이 궁금하세요?</h2><button type="button" class="sheet__x" data-close aria-label="닫기">✕</button></div><p class="muted">${name}${v.stockNo ? `, 관리번호 ${v.stockNo}` : ''}</p>
    ${c.kakao || c.tel ? html`<div class="quick">${c.kakao ? html`<a class="btn btn--line" href="${c.kakao}" target="_blank" rel="noopener">카카오톡 바로 열기</a>` : ''}${c.tel ? html`<a class="btn btn--line" href="${c.tel}">전화 걸기</a>` : ''}</div>` : ''}
    <div class="topics" role="radiogroup" aria-label="상담 유형">${topics.map(([k, t]) => html`<button type="button" role="radio" aria-checked="false" data-topic="${k}">${t}</button>`)}</div>
    <div class="askbox" hidden><p class="muted">문의 문구</p><p class="askbox__t"></p>
      <div class="askbox__b">${c.kakao ? html`<a class="btn btn--main" data-go="kakao" href="${c.kakao}" target="_blank" rel="noopener">문구 복사하고 카카오톡 열기</a>` : html`<button class="btn btn--line" type="button" data-go="copy">문구 복사</button>`}
        ${c.tel ? html`<a class="btn btn--line" href="${c.tel}">전화 걸기 ${c.phone}</a>` : ''}${form ? html`<a class="btn btn--line" data-form href="#">상담 신청 남기기</a>` : ''}</div>
      ${c.kakao ? html`<p class="muted askbox__n">카카오톡이 열리면 대화창에 붙여 넣어 보내 주세요. 아직 전송된 것은 아닙니다.</p>` : ''}</div>
    <div class="intent"${wait || !form ? raw(' hidden') : ''}><p class="muted">구매를 결정하셨나요? 계약이 아니라 구매 의사를 담당 딜러에게 전달합니다.</p><a class="btn btn--line" href="${to(`contact/?type=intent&v=${v.id}`)}">구매 의사 전달</a></div></div>`);
  root.append(d);
  let text = '';
  d.addEventListener('click', async e => {
    if (e.target === d || e.target.closest('[data-close]')) return d.close();
    const t = e.target.closest('[data-topic]');
    if (t) {
      $$('[data-topic]', d).forEach(x => x.setAttribute('aria-checked', x === t));
      const label = t.textContent; text = S.askText(name, v.stockNo, label, pageUrl());
      $('.askbox__t', d).textContent = text; $('.askbox', d).hidden = false;
      const f = $('[data-form]', d); if (f) f.href = t.dataset.topic === 'sell' ? to('sell/') : t.dataset.topic === 'other' ? to('contact/?type=want') : to(`contact/?type=${t.dataset.topic === 'see' ? 'visit' : t.dataset.topic === 'buy' ? 'intent' : 'buy'}&v=${v.id}&topic=${t.dataset.topic}`);
      $('.askbox', d).scrollIntoView({ block: 'nearest' });
    }
    const g = e.target.closest('[data-go]');
    if (g) {
      const ok = await copyText(text); toast(ok ? '문의 문구를 복사했습니다' : '복사하지 못했습니다. 문구를 길게 눌러 복사해 주세요', ok ? 'good' : 'bad');
    }
  });
  $('[data-ask]', b)?.addEventListener('click', () => d.showModal());
}

/* ---------- 신뢰와 가격 근거 ---------- */
async function sections(root, v) {
  const body = $('.body', root); if (!body) return;
  const box = document.createElement('div'); box.className = 'bfsec'; body.prepend(box);
  const inCmp = () => compare.has(v.id);
  const tools = document.createElement('div'); tools.className = 'bftools';
  const drawTools = () => set(tools, html`<button type="button" data-cmp aria-pressed="${inCmp()}">${inCmp() ? '비교 담김' : '비교 담기'}</button><a href="${to('cost/?id=' + v.id)}">총 구매 비용</a><button type="button" data-share>가족에게 공유</button>`);
  drawTools(); box.append(tools);
  tools.addEventListener('click', e => {
    if (e.target.closest('[data-cmp]')) {
      const on = !inCmp(); if (on && compare.size() >= 3) return toast('비교는 3대까지 할 수 있습니다');
      compare.set(v.id, on); drawTools(); $('[data-cmp]', tools).focus();
      if (on && compare.size() > 1) toast('비교할 차량이 2대 이상입니다. 차량 목록에서 비교할 수 있습니다'); else toast(on ? '비교에 담았습니다' : '비교에서 뺐습니다');
    }
    if (e.target.closest('[data-share]')) { track('share', { page: 'car', v: v.id }); shareLink(fullName(v), pageUrl()); }
  });
  const [rep, val, docs, hist] = await Promise.all([S.getReport(v.id), S.getValue(v.id), S.getDocs(v.id), S.getPriceHistory(v.id)]);
  const last = hist[0];
  // 실제 변경 이력이 있을 때만 인하를 표시한다
  if (last && !('showDrop' in v) && last.to === v.price && last.from > last.to) $('.price', root)?.insertAdjacentHTML('afterend', String(html`<p class="pdrop">${man(last.from)}에서 ${num(last.from - last.to)}만원 낮춤 <small>${dateText(last.at)}</small></p>`));
  const out = [];
  if (rep) out.push(html`<section class="sec rep"><div class="rep__h"><h2>PARTNERS REPORT</h2><span class="muted">${rep.checkedAt ? `점검 ${rep.checkedAt}` : ''}</span></div>${summaryOf(rep)}<a class="btn btn--line btn--w" href="${to('report/?id=' + v.id)}">차량 상태 자세히 보기</a></section>`);
  if (docs.length) out.push(html`<section class="sec"><h2>점검·증빙 자료</h2><ul class="doclist">${docs.map(d => html`<li><a href="${d.url}" target="_blank" rel="noopener"><b>${d.title}</b><small>${d.kind}${d.date ? `, ${d.date}` : ''}</small></a></li>`)}</ul></section>`);
  if (val) out.push(valueBox(v, val));
  if (out.length) tools.insertAdjacentHTML('afterend', String(html`${out}`));
}
export function valueBox(v, x) {
  const lo = Math.min(x.lo, v.price), hi = Math.max(x.hi, v.price), p = k => hi > lo ? Math.round((k - lo) / (hi - lo) * 100) : 50;
  const kind = x.kind === 'deal' ? '실거래가' : '판매 희망가(호가)';
  return html`<section class="sec val"><h2>가격 비교</h2>
    <div class="val__bar" role="img" aria-label="비교 매물 ${num(x.lo)}만원부터 ${num(x.hi)}만원, 이 차량 ${num(v.price)}만원"><i style="left:${p(x.lo)}%;right:${100 - p(x.hi)}%"></i><b style="left:${p(v.price)}%"></b></div>
    <dl class="rows"><div><dt>이 차량</dt><dd><b>${man(v.price)}</b></dd></div><div><dt>비교 범위</dt><dd>${num(x.lo)}~${num(x.hi)}만원</dd></div><div><dt>중앙값 / 평균</dt><dd>${num(Math.round(x.med))}만원 / ${num(Math.round(x.avg))}만원</dd></div><div><dt>비교 자료</dt><dd>${x.n}건, ${kind}</dd></div><div><dt>기준일</dt><dd>${x.asOf}</dd></div><div><dt>출처</dt><dd>${x.sources}</dd></div><div><dt>비교 조건</dt><dd>${x.cond}</dd></div></dl>
    <p class="muted">${x.kind === 'deal' ? '확인된 거래 가격이며' : '판매 희망 가격이라 실제 거래 가격과 다를 수 있으며'}, 차량 상태와 옵션에 따라 차이가 납니다.</p></section>`;
}
