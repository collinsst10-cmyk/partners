// 나에게 맞는 테슬라 찾기. 정해진 규칙으로 실제 재고에서만 고른다(AI 아님)
import { $, set, html, num } from '../core/util.js';
import { configured } from '../core/firebase.js';
import * as api from '../core/public-api.js';
import { to } from '../core/site.js';
import { card } from '../core/card.js';
import { wish, drawWishCount } from '../core/site.js';
import { findFit } from '../core/calc.js';
import { trackWish, recStart, recDone, recNext } from '../core/track.js';

const Q = [
  ['budget', '희망 예산은 어느 정도인가요?', [['3500', '3,500만원 이하'], ['4500', '4,500만원 이하'], ['6000', '6,000만원 이하'], ['9000', '9,000만원 이하']]],
  ['people', '주로 몇 명이 타나요?', [['few', '혼자 또는 둘'], ['many', '가족이 함께']]],
  ['purpose', '가장 중요한 용도는 무엇인가요?', [['commute', '출퇴근'], ['family', '가족용'], ['trip', '여행과 주말']]],
  ['distance', '장거리 주행이 잦은가요?', [['long', '자주 다닌다'], ['short', '가끔 또는 거의 없다']]],
  ['charge', '충전 환경은 어떤가요?', [['home', '집에서 충전 가능'], ['work', '직장·근처 충전소'], ['none', '아직 모르겠다']]],
  ['taste', '어느 쪽이 더 끌리나요?', [['space', '넉넉한 공간'], ['perf', '강한 성능'], ['eco', '부담 없는 가격']]],
];
export default async function (root, { home }) {
  let cars = [], failed = false; if (configured) try { cars = (await api.getListed()).filter(v => v.status === 'available'); } catch (e) { console.error(e); failed = true; }
  const a = {}; let i = 0;
  const step = () => {
    const [k, title, opts] = Q[i];
    set(root, html`<section class="pg pg--find"><p class="find__n" aria-live="polite">${i + 1} / ${Q.length}</p><div class="find__bar"><i style="width:${(i + 1) / Q.length * 100}%"></i></div><h1 tabindex="-1">${title}</h1>
      <div class="find__o">${opts.map(([v, l]) => html`<button type="button" data-v="${v}" aria-pressed="${a[k] === v}">${l}</button>`)}</div><div class="find__b">${i ? html`<button class="btn btn--line" type="button" data-back>이전</button>` : ''}<button class="btn btn--line" type="button" data-skip>건너뛰기</button><button class="btn btn--line" type="button" data-now>지금까지로 보기</button></div></section>`);
    if (i) $('h1', root).focus({ preventScroll: true });
  };
  const result = () => {
    const R = findFit({ ...a, budget: a.budget ? +a.budget : 0 }, cars).slice(0, 6); if (!failed) recDone(a, R.length, 'find');
    const want = `contact/?type=want${a.budget ? `&budget=${a.budget}` : ''}${a.purpose ? `&purpose=${encodeURIComponent(Q[2][2].find(x => x[0] === a.purpose)[1])}` : ''}`;
    set(root, html`<section class="pg"><div class="pg__head"><h1 tabindex="-1">${failed ? '차량 정보를 불러오지 못했습니다' : R.length ? `조건에 맞는 차량 ${R.length}대` : '지금은 맞는 차량이 없습니다'}</h1><p class="muted">${R.length ? '선택하신 조건과 차량 정보를 정해진 기준으로 비교한 결과입니다.' : '다른 차를 억지로 권하지 않습니다. 조건을 남겨주시면 맞는 차량이 들어올 때 연락드립니다.'}</p></div>
      ${R.length ? html`<div class="cards">${R.map(r => html`<div class="fit">${card(r.v)}<ul class="fit__w">${r.why.map(w => html`<li>${w}</li>`)}</ul>${r.note.length ? html`<p class="muted">확인해 주세요: ${r.note.join(', ')}</p>` : ''}</div>`)}</div>` : ''}
      <div class="fact"><button class="btn btn--line" type="button" data-again>다시 고르기</button>${R.length > 1 ? html`<a class="btn btn--line" data-rn="compare" href="${to('compare/?ids=' + R.slice(0, 3).map(r => r.v.id).join(','))}">위 차량 비교</a>` : ''}<a class="btn btn--light" data-rn="want" href="${to(want)}">원하는 차량 추천 요청</a></div></section>`);
    $('h1', root).focus({ preventScroll: true }); scrollTo(0, 0);
  };
  const next = () => { i + 1 < Q.length ? (i++, step()) : result(); };
  root.addEventListener('click', e => {
    const ln = e.target.closest('a[data-rn]'); if (ln) return recNext(ln.dataset.rn, 'find');
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.v || 'skip' in d || 'now' in d) recStart('find');
    if (d.v) { a[Q[i][0]] = d.v; next(); } else if ('skip' in d) { delete a[Q[i][0]]; next(); } else if ('back' in d) { i--; step(); } else if ('now' in d) result(); else if ('again' in d) { i = 0; step(); }
    else if (d.wish) { const on = !wish.has(d.wish); wish.set(d.wish, on); b.setAttribute('aria-pressed', on); drawWishCount(); trackWish(d.wish, on, 'find'); }
    else if (d.calc) { const id = b.closest('.card')?.querySelector('[data-wish]')?.dataset.wish; if (id) location.href = to('cost/?id=' + id); }
  });
  step();
}
