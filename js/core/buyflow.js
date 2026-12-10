// 차량 상세의 구매 행동 영역: 하단 구매 바, 상담 유형, 신뢰·가격 근거, 공유와 비교
// 상세 컴포넌트(detail.js)가 그린 뒤 필요한 부분만 바꾼다. 요소가 없으면 건너뛴다.
import { $, $$, html, raw, set, num, man, copyText, toast, dateText } from './util.js';
import { fullName } from './model.js';
import { contactLinks, shareLink, carShareUrl } from './detail.js';
import { compare, to } from './site.js';
import { track } from './track.js';
import * as S from './suite-api.js';
import { summaryOf } from './report-view.js';

const pageUrl = () => location.href.split('#')[0];

export function enhance(root, { vehicle: v, dealer, home = {}, preview = false }) {
  if (!v) return;
  if (v.status === 'sold') return sold(root, v);
  bar(root);
  if (!preview) sections(root, v).catch(e => console.error(e));
}
function sold(root, v) {
  const b = $('.soldbox', root); if (!b || $('[data-want]', b)) return;
  b.insertAdjacentHTML('beforeend', String(html`<p class="soldbox__want"><a class="btn btn--line" data-want href="${to(`contact/?type=want&model=${encodeURIComponent(v.model)}&trim=${encodeURIComponent(v.trim)}`)}">비슷한 차량 추천 요청</a></p>`));
}

/* ---------- 하단 바: 관심 하트를 상담하기 버튼 옆에 둔다(상담은 상담문의 화면에서) ---------- */
function bar(root) {
  const b = $('.bar__in', root), wish = $('[data-wish]', root);
  if (b && wish) { wish.classList.add('bar__wish'); b.prepend(wish); }
}

/* ---------- 신뢰와 가격 근거 ---------- */
async function sections(root, v) {
  const body = $('.body', root); if (!body) return;
  const box = document.createElement('div'); box.className = 'bfsec'; const tc = $('.tc', body); tc ? tc.after(box) : body.prepend(box); // 총 예상 구매비용은 가격 바로 다음
  const inCmp = () => compare.has(v.id);
  const tools = document.createElement('div'); tools.className = 'bftools';
  const ic = d => raw(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`);
  const drawTools = () => set(tools, html`<button type="button" data-cmp aria-pressed="${inCmp()}" aria-label="${inCmp() ? '비교에 담김' : '비교 담기'}">${ic('M4 20V10M10 20V4M16 20v-8M22 20H2')}<span>${inCmp() ? '담김' : '비교'}</span></button><a href="${to('cost/?id=' + v.id)}" aria-label="총 구매 비용">${ic('M5 3h14v18H5zM8 7h8M8 11h2M12 11h2M16 11v6M8 15h2M12 15h2')}<span>총비용</span></a><button type="button" data-share aria-label="가족에게 공유">${ic('M12 3v12M7 8l5-5 5 5M5 13v8h14v-8')}<span>공유</span></button><a href="${to('sell/?car=' + v.id)}" aria-label="내 차 대차">${ic('M7 7h12l-3-3M17 17H5l3 3')}<span>대차</span></a>`);
  drawTools(); ($('.sec--dealer', root) || box).append(tools);
  tools.addEventListener('click', e => {
    if (e.target.closest('[data-cmp]')) {
      const on = !inCmp(); if (on && compare.size() >= 3) return toast('비교는 3대까지 할 수 있습니다');
      compare.set(v.id, on); drawTools(); $('[data-cmp]', tools).focus();
      if (on && compare.size() > 1) toast('비교할 차량이 2대 이상입니다. 차량 목록에서 비교할 수 있습니다'); else toast(on ? '비교에 담았습니다' : '비교에서 뺐습니다');
    }
    if (e.target.closest('[data-share]')) { track('share', { page: 'car', v: v.id }); shareLink(fullName(v), carShareUrl(v.id, pageUrl())); }
  });
  const [rep, val, docs, hist] = await Promise.all([S.getReport(v.id), S.getValue(v.id), S.getDocs(v.id), S.getPriceHistory(v.id)]);
  const last = hist[0];
  // 실제 변경 이력이 있을 때만 인하를 표시한다
  if (last && !('showDrop' in v) && last.to === v.price && last.from > last.to) $('.price', root)?.insertAdjacentHTML('afterend', String(html`<p class="pdrop">${man(last.from)}에서 ${num(last.from - last.to)}만원 낮춤 <small>${dateText(last.at)}</small></p>`));
  const out = [];
  if (rep) out.push(html`<section class="sec rep"><div class="rep__h"><h2>PARTNERS REPORT</h2><span class="muted">${rep.checkedAt ? `점검 ${rep.checkedAt}` : ''}</span></div>${summaryOf(rep)}<a class="btn btn--line btn--w" href="${to('report/?id=' + v.id)}">차량 상태 자세히 보기</a></section>`);
  if (docs.length) out.push(html`<section class="sec"><h2>점검·증빙 자료</h2><ul class="doclist">${docs.map(d => html`<li><a href="${d.url}" target="_blank" rel="noopener"><b>${d.title}</b><small>${d.kind}${d.date ? `, ${d.date}` : ''}</small></a></li>`)}</ul></section>`);
  if (val) out.push(valueBox(v, val));
  if (out.length) box.insertAdjacentHTML('beforeend', String(html`${out}`));
}
export function valueBox(v, x) {
  const lo = Math.min(x.lo, v.price), hi = Math.max(x.hi, v.price), p = k => hi > lo ? Math.round((k - lo) / (hi - lo) * 100) : 50;
  const kind = x.kind === 'deal' ? '실거래가' : '판매 희망가(호가)';
  return html`<section class="sec val"><h2>가격 비교</h2>
    <div class="val__bar" role="img" aria-label="비교 매물 ${num(x.lo)}만원부터 ${num(x.hi)}만원, 이 차량 ${num(v.price)}만원"><i style="left:${p(x.lo)}%;right:${100 - p(x.hi)}%"></i><b style="left:${p(v.price)}%"></b></div>
    <dl class="rows"><div><dt>이 차량</dt><dd><b>${man(v.price)}</b></dd></div><div><dt>비교 범위</dt><dd>${num(x.lo)}~${num(x.hi)}만원</dd></div><div><dt>중앙값 / 평균</dt><dd>${num(Math.round(x.med))}만원 / ${num(Math.round(x.avg))}만원</dd></div><div><dt>비교 자료</dt><dd>${x.n}건, ${kind}</dd></div><div><dt>기준일</dt><dd>${x.asOf}</dd></div><div><dt>출처</dt><dd>${x.sources}</dd></div><div><dt>비교 조건</dt><dd>${x.cond}</dd></div></dl>
    <p class="muted">${x.kind === 'deal' ? '확인된 거래 가격이며' : '판매 희망 가격이라 실제 거래 가격과 다를 수 있으며'}, 차량 상태와 옵션에 따라 차이가 납니다.</p></section>`;
}
