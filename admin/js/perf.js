// 매물별 성과와 규칙 기반 영업 전략. 표본이 적으면 판단을 보류한다
import { html, set, man, toMs, num, dateText } from '../../js/core/util.js';
import { STATUS, fullName, TESLA, STAGES, isListed } from '../../js/core/model.js';
import * as api from './api.js';
import * as S from './suite.js';
import { list, listLeads, listEvents, loadBiz, count, pct, median } from './data.js';
import { head, empty, table, sec, kpis, won, signed, hbars } from './kit.js';

const MIN = 20; // 조회 기록이 이보다 적으면 전환을 판단하지 않는다
export default async function (box, { label, p }) {
  const [biz, L, ev, home, C, P] = await Promise.all([loadBiz(), listLeads(), listEvents(90), api.getHome(), list('customers').catch(() => []), S.listProposals().catch(() => [])]), on = home.analytics === true;
  const E = (t, id) => ev.filter(e => e.t === t && e.v === id), su = a => new Set(a.map(e => e.sid)).size;
  const rows = biz.rows.map(r => { const id = r.v.id, ld = L.filter(l => l.vehicleId === id); return { ...r, view: su(E('view', id)), views: E('view', id).length, wish: E('wish', id).length, share: E('share', id).length, click: E('tel', id).length + E('kakao', id).length, lead: ld.filter(l => l.type === 'buy').length, visit: ld.filter(l => l.type === 'visit').length, pub: r.v.published && r.v.status !== 'sold' ? Math.floor((Date.now() - (toMs(r.v.statusAt) || toMs(r.v.createdAt))) / 864e5) : null }; });
  const no = html`<span class="muted">-</span>`, off = on ? '' : html`<p class="note">이용 통계 수집이 꺼져 있어 조회·클릭은 표시하지 않습니다. <a class="link" href="#/settings/data">데이터 연동 설정</a></p>`;
  const T = (r, sold) => ({ id: r.v.id, cells: [html`<a href="#/vehicles/${r.v.id}"><b>${fullName(r.v)}</b><small>${r.v.stockNo}</small></a>`, html`<span class="st st--${r.v.status}">${STATUS[r.v.status]}</span>`, sold ? `${r.days}일` : r.pub != null ? `${r.pub}일` : no, on ? html`${r.view}<small>조회 ${r.views}회</small>` : no, on ? r.wish : no, on ? r.share : no, on ? r.click : no, r.lead, r.visit, sold ? (r.sale != null ? man(r.sale) : html`<span class="warn">미입력</span>`) : man(r.v.price), sold ? signed(r.profit) : signed(r.expected)] });
  const cols = s => ['차량', '상태', { t: s ? '판매 소요' : '공개 기간', n: 1 }, { t: '조회 방문자', n: 1 }, { t: '관심', n: 1 }, { t: '공유', n: 1 }, { t: '상담 버튼', n: 1 }, { t: '상담 접수', n: 1 }, { t: '예약', n: 1 }, { t: s ? '판매가' : '판매 가격', n: 1 }, { t: s ? '차량 거래 이익' : '예상 거래 이익', n: 1 }];
  if (p.tab === 'strategy') {
    const adv = [], hold = [], wants = L.filter(l => l.type === 'want' && !['done', 'lost'].includes(l.status));
    for (const m of Object.keys(TESLA)) { const w = wants.filter(l => l.detail?.model === m).length + C.filter(c => c.model === m && !['delivered', 'closed'].includes(c.stage)).length, s = biz.rows.filter(r => r.v.model === m && r.v.status === 'available').length; if (w >= 2 && w > s) adv.push([`${m} 수요가 보유보다 많습니다`, `희망 고객 ${w}명, 판매 가능 ${s}대. 매입 후보를 검토해 보세요.`, '#/radar']); }
    for (const r of rows.filter(x => !x.sold && x.v.published)) { if (!on) break; if (r.view >= MIN && r.lead + r.visit + r.click === 0) adv.push([`${fullName(r.v)}: 조회 ${r.view}명, 문의 없음`, '가격, 대표 사진, 미확인 항목, 상태 설명을 확인해 보세요. 조회와 문의 사이의 원인은 이 자료만으로 알 수 없습니다.', `#/vehicles/${r.v.id}`]); }
    for (const r of rows.filter(x => !x.sold && x.pub > 60)) adv.push([`${fullName(r.v)}: ${r.pub}일째 판매 중`, '가격과 사진 구성을 다시 검토해 보세요.', `#/vehicles/${r.v.id}`]);
    const sold = biz.rows.filter(r => r.sold && r.hasBuyDate && r.f.saleDate), band = r => r.sale == null ? null : r.sale < 4000 ? '4,000만원 미만' : r.sale < 6000 ? '4,000~6,000만원' : '6,000만원 이상', G = count(sold, band).filter(x => x[1] >= 3).map(([k]) => [k, median(sold.filter(r => band(r) === k).map(r => r.days)), sold.filter(r => band(r) === k).length]).sort((a, b) => a[1] - b[1]);
    if (G.length > 1) adv.push([`${G[0][0]} 차량의 판매 기간이 짧은 편입니다`, G.map(g => `${g[0]} 중앙값 ${g[1]}일(${g[2]}대)`).join(', '), '#/finance/turnover']); else hold.push(`가격대별 판매 기간: 구간마다 3대 이상 판매 기록이 필요합니다(현재 ${sold.length}대).`);
    const withP = new Set(P.map(x => x.note.customerId).filter(Boolean)), conv = a => [a.filter(c => ['contract', 'delivered'].includes(c.stage)).length, a.length], a1 = conv(C.filter(c => withP.has(c.id))), a2 = conv(C.filter(c => !withP.has(c.id)));
    if (a1[1] >= 10 && a2[1] >= 10) adv.push(['맞춤 추천과 계약 전환 비교', `추천 전달 고객 ${pct(...a1)} (${a1[1]}명), 그 외 ${pct(...a2)} (${a2[1]}명). 추천 때문에 달라졌다고 단정할 수 없습니다.`, '#/proposals']); else hold.push(`맞춤 추천의 계약 전환: 두 집단에 각각 10명 이상 필요합니다(현재 ${a1[1]}명, ${a2[1]}명).`);
    if (!on) hold.push('조회 대비 문의: 이용 통계 수집이 꺼져 있습니다.');
    return set(box, html`${head(label, '정해진 규칙으로 실제 자료를 비교한 결과입니다. AI 분석이 아니며 원인을 단정하지 않습니다.')}${sec('검토할 내용', adv.length ? html`<ul class="adv">${adv.map(([t, d, h]) => html`<li><a href="${h}"><b>${t}</b><p>${d}</p></a></li>`)}</ul>` : empty('지금 검토할 내용이 없습니다'))}${hold.length ? sec('자료가 부족해 판단을 보류한 항목', html`<ul class="plain">${hold.map(h => html`<li>${h}</li>`)}</ul>`) : ''}`);
  }
  if (p.tab === 'fit') {
    const open = C.filter(c => !['delivered', 'closed'].includes(c.stage)), w = L.filter(l => l.type === 'want' && !['done', 'lost'].includes(l.status));
    return set(box, html`${head(label, '고객 관리와 희망 차량 요청에 실제로 입력된 내용만 집계합니다.')}<div class="cols">${sec('구매 목적', C.some(c => c.purpose) ? hbars(count(C, c => c.purpose), { fmt: v => `${v}명` }) : empty('입력된 구매 목적이 없습니다'))}${sec('유입 경로별 고객', C.some(c => c.source) ? hbars(count(C, c => c.source), { fmt: v => `${v}명` }) : empty('입력된 유입 경로가 없습니다'))}${sec('선호 색상', w.some(l => l.detail?.color) ? hbars(count(w, l => l.detail?.color), { fmt: v => `${v}건` }) : empty('희망 색상 자료가 없습니다'))}${sec('구매 예정 시기', [...open, ...w].some(x => x.timing || x.detail?.timing) ? hbars(count([...open, ...w], x => x.timing || x.detail?.timing), { fmt: v => `${v}명` }) : empty('입력된 시기가 없습니다'))}</div>
      ${sec('공급과 수요', table(['모델', { t: '희망 고객', n: 1 }, { t: '판매 가능', n: 1 }, { t: '계약 진행', n: 1 }, { t: '부족', n: 1 }, { t: '평균 판매 기간', n: 1 }], Object.keys(TESLA).map(m => { const d = w.filter(l => l.detail?.model === m).length + open.filter(c => c.model === m).length, s = biz.rows.filter(r => r.v.model === m && r.v.status === 'available').length, k = biz.rows.filter(r => r.sold && r.v.model === m && r.hasBuyDate && r.f.saleDate); return [m, d, s, biz.rows.filter(r => r.v.model === m && r.v.status === 'contract').length, d > s ? html`<b class="warn">${d - s}</b>` : '-', k.length >= 3 ? `${Math.round(k.reduce((a, r) => a + r.days, 0) / k.length)}일 (${k.length}대)` : html`<span class="muted">3대 미만</span>`]; })))}`);
  }
  const open = rows.filter(r => !r.sold).sort((a, b) => b.view - a.view), sold = rows.filter(r => r.sold), idle = on ? open.filter(r => r.v.published && r.view >= MIN && !r.lead && !r.visit) : [];
  // 손봐야 할 차: 조회는 많은데 접수가 없으면 확인할 항목을 같은 줄에 보여 준다
  const fix = r => [r.v.photoCount < 8 && '사진 8장 미만', r.v.ev.soh == null && '배터리 미확인', r.v.condition.accident.v === 'unknown' && '사고 이력 미확인', !r.v.intro && '소개 문구 없음'].filter(Boolean).join(', ') || '가격과 상태 설명';
  const avg = sold.length ? Math.round(sold.reduce((a, r) => a + (r.days || 0), 0) / sold.length) : null;
  const st = { tab: idle.length ? 'idle' : 'open' };
  const draw = () => { const R = st.tab === 'sold' ? sold : st.tab === 'idle' ? idle : open, s = st.tab === 'sold';
    set(box, html`${head(label, '조회는 최근 90일, 상담과 예약은 전체 기간입니다. 버튼 클릭은 실제 상담과 다릅니다.')}${off}
    ${kpis([['판매 중', `${open.length}대`], ['조회 방문자(90일)', on ? num(open.reduce((a, r) => a + r.view, 0)) : '-'], ['상담 접수', `${num(open.reduce((a, r) => a + r.lead, 0))}건`, '', '판매 중 차량'], ['조회 많고 접수 없음', `${idle.length}대`, '', `방문자 ${MIN}명 이상`], ['평균 판매 소요', avg != null ? `${avg}일` : '-', '', `판매 완료 ${sold.length}대`]])}
    <section class="sec"><div class="sec__h"><div class="seg" role="group" aria-label="보기">${[['idle', `손봐야 할 차 ${idle.length}`], ['open', `판매 중 ${open.length}`], ['sold', `판매 완료 ${sold.length}`]].map(([k, l]) => html`<button type="button" data-t="${k}" aria-pressed="${st.tab === k}">${l}</button>`)}</div></div>
    <div class="mk-scroll" style="--mk-top:420px">${st.tab === 'idle' ? table(['차량', { t: '조회 방문자', n: 1 }, { t: '상담 버튼', n: 1 }, '확인해 볼 항목'], idle.map(r => [html`<a href="#/vehicles/${r.v.id}"><b>${fullName(r.v)}</b></a>`, r.view, r.click, fix(r)]), { empty: empty('지금은 손봐야 할 차가 없습니다', on ? `조회 방문자 ${MIN}명 이상인데 상담·예약이 없는 차를 여기에 모읍니다.` : '이용 통계 수집이 켜져 있어야 판단합니다.') })
      : table(cols(s), R.map(r => T(r, s)), { empty: empty(s ? '판매 완료 차량이 없습니다' : '판매 중인 차량이 없습니다') })}</div></section>
    <p class="muted">차량 거래 이익은 판매가에서 매입가와 차량별 비용을 뺀 값이며, 고정비와 세금을 반영한 사업 순이익이 아닙니다.</p>`); };
  box.onclick = e => { const b = e.target.closest('[data-t]'); if (b) { st.tab = b.dataset.t; draw(); } };
  draw();
}
