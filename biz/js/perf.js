// 성과(대표 전용, 사용자 결정 2026-12-10·2026-12-14): 월 판매 대수·매출·이익과 최근 6개월 추이.
// 새 데이터를 만들지 않고 PC 관리자 '매출 및 손익'과 같은 계산(admin/js/data.js loadBiz)을 쓴다.
// 개발자 계정에는 메뉴를 보이지 않고, 주소로 들어와도 자료를 읽지 않는다. HOME에는 성과 수치를 두지 않는다.
import { html, set, $, num } from '../../js/core/util.js';
import * as api from '../../admin/js/api.js';
import { loadBiz, months } from '../../admin/js/data.js';
import { bar, empty } from './ui.js';

const back = '#/ops';
const sum = (a, f) => a.reduce((s, x) => s + (+f(x) || 0), 0);
// 만원 단위 → 짧은 표기(1억 2,340만)
const won = n => { if (n == null) return '—'; const s = n < 0 ? '−' : '', a = Math.abs(Math.round(n)), e = Math.floor(a / 1e4), r = a % 1e4; return s + (e ? `${e}억${r ? ` ${num(r)}만` : ''}` : `${num(r)}만`); };
const short = n => Math.abs(n) >= 1e4 ? `${(n / 1e4).toFixed(1).replace(/\.0$/, '')}억` : num(Math.round(n));
const label = m => `${+m.slice(5)}월`;
const KEYS = { n: '판매', rev: '매출', prof: '이익' };

// 한 달 묶음: 판매 대수, 매출(판매가 합), 이익(차량 이익 합 − 차량에 묶이지 않은 공통 비용), 손익 계산이 안 된 차량 수
export function monthStat(biz, m) {
  const R = biz.rows.filter(r => r.sold && r.month === m), P = R.filter(r => r.profit != null);
  const ex = sum(biz.expenses.filter(e => !e.vehicleId && (e.date || '').startsWith(m)), e => e.amount);
  return { m, n: R.length, rev: sum(R, r => r.sale), prof: sum(P, r => r.profit) - ex, miss: R.length - P.length };
}

export default async function (box, { parts, alive }) {
  if (!api.isBoss()) { set(box, html`${bar('성과', { back })}<section class="pad">${empty('대표만 볼 수 있습니다', '매출과 이익은 대표 계정에서만 열립니다.')}</section>`); return; }
  const biz = await loadBiz();
  if (!alive()) return;
  const M = months(6), S = M.map(m => monthStat(biz, m)), year = M[5].slice(0, 4);
  let at = M.includes(parts[1]) ? M.indexOf(parts[1]) : 5, key = 'n';
  const Y = months(+M[5].slice(5)).map(m => monthStat(biz, m)), SY = biz.rows.filter(r => r.sold && r.month.startsWith(year)), yr = { days: SY.length ? Math.round(sum(SY, r => r.days) / SY.length) : null, n: sum(Y, x => x.n), rev: sum(Y, x => x.rev), prof: sum(Y, x => x.prof), miss: sum(Y, x => x.miss) };
  const draw = () => {
    const s = S[at], p = S[at - 1], diff = p ? s.n - p.n : null, vals = S.map(x => x[key]), top = Math.max(1, ...vals.map(Math.abs));
    set(box, html`${bar('성과', { back })}<section class="pad perf">
      <div class="perf-mon"><button type="button" data-mv="-1" aria-label="이전 달" ${at ? '' : 'disabled'}>‹</button><b>${s.m.slice(0, 4)}년 ${label(s.m)}</b><button type="button" data-mv="1" aria-label="다음 달" ${at < 5 ? '' : 'disabled'}>›</button></div>
      <div class="perf-card perf-card--dark">
        <div class="perf-hero"><span>판매</span><strong>${s.n}<small>대</small></strong>${diff != null ? html`<em>지난달보다 ${diff > 0 ? `${diff}대 더` : diff < 0 ? `${-diff}대 덜` : '같음'}</em>` : ''}</div>
        <div class="perf-two"><div><span>매출</span><strong>${won(s.rev)}</strong></div><div><span>이익</span><strong class="${s.prof < 0 ? 'is-neg' : ''}">${s.n || s.prof ? won(s.prof) : '0만'}</strong></div></div>
        ${s.miss ? html`<p class="perf-note">매입가·판매가가 빠진 ${s.miss}대는 이익에서 빠졌습니다.</p>` : ''}
      </div>
      <div class="perf-card">
        <div class="perf-head"><h2>최근 6개월${key === 'n' ? '' : html`<small> 만원</small>`}</h2><div class="perf-keys" role="group" aria-label="보기">${Object.entries(KEYS).map(([k, t]) => html`<button type="button" data-k="${k}" aria-pressed="${k === key}">${t}</button>`)}</div></div>
        <div class="perf-chart" role="img" aria-label="최근 6개월 ${KEYS[key]}: ${S.map(x => `${label(x.m)} ${key === 'n' ? `${x.n}대` : won(x[key])}`).join(', ')}">
          ${S.map((x, i) => html`<button type="button" data-at="${i}" class="${i === at ? 'is-on' : ''}" aria-label="${label(x.m)}"><small>${key === 'n' ? x.n : short(x[key])}</small><i class="${x[key] < 0 ? 'is-neg' : ''}" style="height:${Math.round(Math.abs(x[key]) / top * 100)}%"></i><span>${label(x.m)}</span></button>`)}
        </div>
      </div>
      <div class="perf-card">
        <div class="perf-head"><h2>${year}년 누적</h2>${yr.miss ? html`<small>이익 미계산 ${yr.miss}대</small>` : ''}</div>
        <div class="perf-three"><div><span>판매</span><strong>${yr.n}대</strong></div><div><span>매출</span><strong>${won(yr.rev)}</strong></div><div><span>이익</span><strong class="${yr.prof < 0 ? 'is-neg' : ''}">${won(yr.prof)}</strong></div></div>
        <div class="perf-three perf-three--sub"><div><span>대당 이익</span><strong>${yr.n - yr.miss ? won(Math.round(sum(Y, x => x.prof) / (yr.n - yr.miss))) : '—'}</strong></div><div><span>평균 판매 기간</span><strong>${yr.days == null ? '—' : `${yr.days}일`}</strong></div><div><span>공개 중</span><strong>${biz.rows.filter(r => !r.sold && r.v.published).length}대</strong></div></div>
      </div>
      <p class="muted small perf-foot">세부 내역은 <a class="ops-link" href="../admin/#/finance">PC 관리자 매출 및 손익</a></p>
    </section>`);
  };
  box.addEventListener('click', e => {
    const t = e.target.closest('[data-mv],[data-k],[data-at]'); if (!t) return;
    if (t.dataset.mv) at = Math.min(5, Math.max(0, at + +t.dataset.mv));
    else if (t.dataset.k) key = t.dataset.k;
    else at = +t.dataset.at;
    draw();
  });
  draw();
}
