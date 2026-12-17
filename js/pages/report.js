// PARTNERS REPORT 상세: 자체 차량 상태 안내
import { $, $$, set, html } from '../core/util.js';
import { configured } from '../core/firebase.js';
import * as api from '../core/public-api.js';
import * as S from '../core/suite-api.js';
import { fullName } from '../core/model.js';
import { openViewer } from '../core/viewer.js';
import { to } from '../core/site.js';
import { trackOnce } from '../core/track.js';
import { RITEMS, VIEWS, badge, summaryOf, diagram, markList, fillReport } from '../core/report-view.js';

const paras = t => String(t || '').split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => html`<p>${s}</p>`);
const row = (k, v) => v ? html`<div><dt>${k}</dt><dd>${v}</dd></div>` : '';
export function reportView(v, r0, media, docs) {
  const r = fillReport(r0), b = r.battery, ev = v.ev, pic = id => media.find(m => m.id === id);
  return html`<section class="pg pg--rep"><div class="fp rfp"><div class="pg__head"><p class="muted">PARTNERS REPORT</p><h1>${fullName(v)}</h1><p class="muted">${[v.stockNo, v.year && `${v.year}년`, r.checkedAt && `점검 ${r.checkedAt}`, r.checker && `확인 ${r.checker}`].filter(Boolean).join(', ')}</p></div>
    ${summaryOf(r)}
    <p class="repnote">자체 차량 상태 안내 자료입니다. 제조사 인증이나 법정 성능·상태점검기록부를 대신하지 않으며, ‘미확인’은 이상이 없다는 뜻이 아닙니다.</p></div>
    <div class="ritems fp">${Object.entries(RITEMS).map(([k, l]) => html`<div class="ritem"><div><h2>${l}</h2>${r.items[k].note ? paras(r.items[k].note) : ''}</div>${badge(r.items[k].s)}</div>`)}</div>
    ${v.fuel === '전기' ? html`<section class="rsec fp"><h2>배터리 진단</h2>${ev.soh != null ? html`<p class="soh"><b>${ev.soh}%</b><span>배터리 건강도(SOH)</span></p><dl class="rows">${row('진단 일자', ev.sohDate)}${row('진단 방법', ev.sohMethod || b.method)}${row('측정 조건', b.cond)}${row('진단 자료', b.doc)}${row('확인된 보증', ev.warranty)}${row('설명', b.note)}</dl><p class="muted">배터리 건강도는 남은 용량의 비율이며 현재 충전량과 다릅니다. 진단 방법이 다르면 수치를 그대로 비교하기 어렵습니다.</p>` : html`<p><span class="unk">진단 자료 미등록</span></p>${row('확인된 보증', ev.warranty) ? html`<dl class="rows">${row('확인된 보증', ev.warranty)}</dl>` : ''}`}</section>` : ''}
    <section class="rsec fp"><h2>사용 흔적 위치</h2>${r.marks.length ? html`<div class="cdgs">${Object.keys(VIEWS).map(k => diagram(k, r.marks))}</div>${markList(r.marks, true)}<p class="muted">위치를 설명하기 위한 도식입니다. 실제 상태는 사진으로 확인해 주세요.</p>` : html`<p class="muted">표시한 위치가 없습니다. 점검 항목의 확인 상태를 함께 봐 주세요.</p>`}</section>
    ${r.flaws.length || r.cons || r.pros ? html`<div class="fp">` : ''}${r.flaws.length || r.cons ? html`<section class="rsec rsec--flaw"><h2>이 차의 아쉬운 점</h2>${paras(r.cons)}${r.flaws.map(f => html`<article class="flaw"><h3>${f.title}</h3>${paras(f.note)}<div class="flaw__p">${(f.mids || []).map(pic).filter(Boolean).map(m => html`<button type="button" data-pic="${m.id}"><img src="${m.s}" alt="${f.title} 사진" loading="lazy"></button>`)}</div></article>`)}</section>` : ''}
    ${r.pros ? html`<section class="rsec"><h2>이 차의 장점</h2>${paras(r.pros)}</section>` : ''}${r.flaws.length || r.cons || r.pros ? html`</div>` : ''}
    <div class="fp rfp--end">${docs.length ? html`<section class="rsec"><h2>점검·증빙 자료</h2><ul class="doclist">${docs.map(d => html`<li><a href="${d.url}" target="_blank" rel="noopener"><b>${d.title}</b><small>${d.kind}${d.date ? `, ${d.date}` : ''}</small></a></li>`)}</ul></section>` : ''}
    <div class="fact"><a class="btn btn--light" href="${to('car/?id=' + v.id)}">차량으로 돌아가기</a><a class="btn btn--line" href="${to(`contact/?type=buy&v=${v.id}&topic=battery`)}">상태 문의하기</a></div></div></section>`;
}
export default async function (root, { home }) {
  const id = new URLSearchParams(location.search).get('id') || '';
  const miss = () => set(root, html`<section class="pg"><div class="empty"><b>공개된 리포트가 없습니다</b><a class="btn btn--light" href="${to('cars/')}">판매 중인 차량 보기</a></div></section>`);
  if (!configured || !/^[a-z0-9]{6,40}$/.test(id)) return miss();
  const [d, r] = await Promise.all([api.getVehicle(id), S.getReport(id)]); if (!d || !r || d.vehicle.status === 'sold') return miss();
  const docs = await S.getDocs(id);
  document.title = `${fullName(d.vehicle)} 리포트 | ${home.brandName}`;
  set(root, reportView(d.vehicle, r, d.media, docs)); trackOnce('report', id, { page: 'report', v: id });
  root.addEventListener('click', e => { const b = e.target.closest('[data-pic]'); if (!b) return; const i = d.media.findIndex(m => m.id === b.dataset.pic); if (i >= 0) openViewer(d.media.map(m => ({ src: m.l, low: m.m, label: m.category })), i); });
}
