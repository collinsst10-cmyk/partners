// 차량별 관심도: 조회·관심 등록·상담을 차량별로 비교한다. 고객 화면에는 숫자를 내보내지 않고, 조건을 채운 배지만 공개 문서에 적는다
import { html, set, toMs, num } from '../../js/core/util.js';
import { STATUS, fullName } from '../../js/core/model.js';
import * as api from './api.js';
import { listLeads, save, pct } from './data.js';
import { fs } from '../../js/core/firebase.js';
import { allEvents } from './evcache.js';
import { head, empty, table, sec, kpis } from './kit.js';

import { aggregate, hotOf, RULE, DAY } from './interest-calc.js';
const PERIODS = { 7: '최근 7일', 30: '최근 30일', 90: '최근 90일', 0: '전체 기간' };
const SORTS = { view30: '최근 30일 조회', view: '총 조회', now: '현재 관심', adds: '관심 등록', lead: '상담 문의', conv: '전환율', rise: '관심 증가폭' };
const VIEWS = { all: '전체 차량', weak: '조회는 많지만 관심이 낮은 차량', idle: '관심은 많지만 상담이 적은 차량', rising: '관심이 늘고 있는 차량', low: '관심이 낮은 차량', sold: '판매 완료 차량' };

export default async function (box, { label }) {
  const [vs, L, ev, home] = await Promise.all([api.listVehicles(), listLeads(), listOf(['view', 'wish', 'unwish']), api.getHome()]);
  const on = home.analytics === true, A = aggregate(ev), now = Date.now(), known = new Set(vs.map(v => v.id));
  // 삭제된 차량도 기록이 남아 있으면 분석에 포함한다
  const cars = [...vs.filter(v => !v.isTest), ...[...A.keys()].filter(id => !known.has(id)).map(id => ({ id, gone: true }))];
  const st = { d: 30, sort: 'view30', view: 'all' };
  const zero = { views: [], adds: [], view: 0, view7: 0, view30: 0, now: 0, wk: [0, 0, 0] };
  const rows = cars.map(v => {
    const s = A.get(v.id) || zero, ld = L.filter(l => l.vehicleId === v.id), age = Math.floor((now - (toMs(v.statusAt) || toMs(v.createdAt) || now)) / DAY);
    return { v, s, ld, hot: v.gone || v.status !== 'available' || !v.published ? '' : hotOf(s), live: !v.gone && v.published && v.status !== 'sold', age };
  });
  await syncBadges(rows, on);

  const draw = () => {
    const inP = t => !st.d || now - t < st.d * DAY;
    const R = rows.map(r => { const adds = r.s.adds.filter(inP).length, lead = r.ld.filter(l => inP(toMs(l.createdAt))).length;
      return { ...r, adds, lead, conv: adds ? lead / adds : null, rise: r.s.wk[0] - r.s.wk[1],
        flag: [
          r.live && r.s.view30 >= RULE.minView && r.s.adds.filter(t => now - t < 30 * DAY).length / r.s.view30 < RULE.weakWish && ['weak', '조회 대비 관심 낮음'],
          r.live && r.s.now >= RULE.idleWish && !r.ld.length && ['idle', '관심 대비 상담 없음'],
          r.hot === 'rising' && ['rising', '관심 증가'], r.hot === 'steady' && ['steady', '꾸준한 관심'],
          r.live && r.v.status === 'available' && r.age >= RULE.lowDays && r.s.view30 < RULE.lowView && ['low', '관심 낮음'],
          r.v.status === 'sold' && r.ld.length && ['sold', '상담 후 판매'],
        ].filter(Boolean) }; });
    const has = k => r => r.flag.some(f => f[0] === k), PICK = { all: () => true, weak: has('weak'), idle: has('idle'), rising: r => r.s.wk[0] > r.s.wk[1] && r.s.wk[0] > 0, low: has('low'), sold: r => r.v.status === 'sold' }, pick = PICK[st.view];
    const key = { view30: r => r.s.view30, view: r => r.s.view, now: r => r.s.now, adds: r => r.adds, lead: r => r.lead, conv: r => r.conv ?? -1, rise: r => r.rise }[st.sort];
    const shown = R.filter(pick).sort((a, b) => key(b) - key(a) || b.s.view - a.s.view), P = PERIODS[st.d];
    const tot = R.reduce((a, r) => (a.v += r.s.view30, a.n += r.s.now, a.a += r.adds, a.l += r.lead, a), { v: 0, n: 0, a: 0, l: 0 });
    const sel = (k, o, l) => html`<label class="muted">${l} <select data-k="${k}" style="width:auto">${Object.entries(o).map(([v, t]) => html`<option value="${v}" ${String(st[k]) === v ? 'selected' : ''}>${t}</option>`)}</select></label>`;
    const nm = r => r.v.gone ? html`<b>삭제된 차량</b><small>${r.v.id}</small>` : html`<a href="#/vehicles/${r.v.id}"><b>${fullName(r.v)}</b><small>${r.v.stockNo || ''}</small></a>`;
    set(box, html`${head(label, '실제 고객 기록만 집계합니다(관리자·미리보기·예시 제외). 같은 기기의 같은 차량 조회는 24시간에 한 번만 셉니다. 고객 화면에는 숫자를 보여주지 않습니다.', html`${sel('d', PERIODS, '기간')}${sel('sort', SORTS, '정렬')}`)}
      ${on ? '' : html`<p class="note">이용 통계 수집이 꺼져 있어 새 기록이 쌓이지 않습니다. <a class="link" href="#/settings/data">데이터 연동 설정</a></p>`}
      ${kpis([['최근 30일 조회', num(tot.v)], ['현재 관심 등록', `${num(tot.n)}명`], [`관심 등록 (${P})`, `${num(tot.a)}회`], [`상담 문의 (${P})`, `${num(tot.l)}건`, null, `관심 대비 ${pct(tot.l, tot.a)}`]])}
      <div class="tabs" role="group" aria-label="보기">${Object.entries(VIEWS).map(([k, t]) => html`<button type="button" data-view="${k}" aria-pressed="${st.view === k}">${t} <b>${R.filter(PICK[k]).length}</b></button>`)}</div>
      ${sec(html`${VIEWS[st.view]} <small class="muted">관심 등록·상담 문의는 ${P} 기준</small>`, html`<div class="mk-scroll" style="--mk-top:560px">${table(['차량', '상태', { t: '총 조회', n: 1 }, { t: '7일 조회', n: 1 }, { t: '30일 조회', n: 1 }, { t: '현재 관심', n: 1 }, { t: '관심 등록', n: 1 }, { t: '상담 문의', n: 1 }, { t: '전환율', n: 1 }, '확인'],
        shown.map(r => ({ id: r.v.id, cells: [nm(r), r.v.gone ? html`<span class="muted">삭제</span>` : html`<span class="st st--${r.v.status}">${STATUS[r.v.status]}</span>${r.v.published ? '' : html`<small>비공개</small>`}`,
          num(r.s.view), num(r.s.view7), num(r.s.view30), num(r.s.now), num(r.adds), num(r.lead), r.conv == null ? html`<span class="muted">-</span>` : pct(r.lead, r.adds),
          r.s.view < RULE.minView && !r.flag.length ? html`<span class="muted">자료 부족</span>` : r.flag.map(f => html`<span class="tag">${f[1]}</span> `)] })),
        { empty: empty('해당하는 차량이 없습니다') })}</div>`)}
      <p class="muted">상담 문의는 차량을 지정해 접수된 구매·방문·문의 건입니다. 전환율은 같은 기간의 관심 등록 대비 상담 문의 비율이며 인과관계를 뜻하지 않습니다.
        고객 화면 배지: 관심 증가(최근 7일 신규 관심 ${RULE.rising}명 이상, 직전 7일의 2배 이상), 꾸준한 관심(3주 연속 신규 관심, 현재 ${RULE.steady}명 이상). 이 화면을 열 때 갱신되며 8일이 지나면 고객 화면에서 사라집니다.</p>`);
  };
  box.onchange = e => { const k = e.target.dataset?.k; if (k) { st[k] = k === 'd' ? +e.target.value : e.target.value; draw(); } };
  box.onclick = e => { const b = e.target.closest('[data-view]'); if (b) { st.view = b.dataset.view; draw(); } };
  draw();
}

const listOf = async types => (await allEvents()).filter(e => types.includes(e.t));

// 공개 배지 문서에는 차량 번호 목록만 적는다(숫자 없음). 수집이 꺼져 있으면 비운다
// top: 판매 중인 차 중 최근 7일 조회가 많은 순(3회 이상, 최대 3대) → 고객 매물조회 첫 화면 '가장 인기 많은 매물'
async function syncBadges(rows, on) {
  const top = on ? rows.filter(r => r.v.status === 'available' && r.s.view7 >= 3).sort((a, b) => b.s.view7 - a.s.view7 || b.s.view30 - a.s.view30).slice(0, 3).map(r => r.v.id) : [];
  const rising = on ? rows.filter(r => r.hot === 'rising').map(r => r.v.id).sort() : [], steady = on ? rows.filter(r => r.hot === 'steady').map(r => r.v.id).sort() : [];
  try {
    const f = await fs(), cur = (await f.getDoc(f.doc(f.db, 'homepageSettings', 'interest'))).data() || {};
    const same = JSON.stringify(cur.rising || []) === JSON.stringify(rising) && JSON.stringify(cur.steady || []) === JSON.stringify(steady) && JSON.stringify(cur.top || []) === JSON.stringify(top);
    if (same && Date.now() - (+cur.at || 0) < DAY) return;
    if (same && !rising.length && !steady.length && !top.length && !cur.at) return;
    await save('homepageSettings', 'interest', { at: Date.now(), rising, steady, top });
  } catch (e) { console.error(e); }
}
