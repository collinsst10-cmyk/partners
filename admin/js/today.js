// 오늘의 업무와 알림: 저장된 실제 데이터에서 그때그때 계산한다. 자동 발송은 없다
// 예전 '오늘의 업무' 화면은 HOME에 통합되었고, HOME이 tasks·detailBlocks·bindLeads를 쓴다
import { html, set, toMs, dateText, man } from '../../js/core/util.js';
import { fullName, STAGES, LEAD_TYPES, isListed } from '../../js/core/model.js';
import { mediaPath } from '../../js/core/firebase.js';
import * as api from './api.js';
import { list, listLeads, today, dayOf } from './data.js';
import { head, empty, kpis, table } from './kit.js';
import { phone, openLead, detailText } from './customers.js';
import { matchWant } from '../../js/core/calc.js';

const DAY = 864e5;
// data: 이미 읽은 [차량, 상담, 고객, 매입 후보]를 넘기면 다시 읽지 않는다(Business 앱 HOME)
export async function tasks({ staleDays = 60, data } = {}) {
  const [vs, L, C, A] = data || await Promise.all([api.listVehicles(), listLeads(), list('customers').catch(() => []), list('auctionListings').catch(() => [])]), t = today(), cars = vs.filter(v => !v.isTest && !v.deletedAt), out = {};
  const openL = L.filter(l => !['done', 'lost'].includes(l.status)), openC = C.filter(c => !['delivered', 'closed'].includes(c.stage));
  out.fresh = openL.filter(l => l.status === 'new');
  out.call = [...openL.filter(l => l.nextAt && l.nextAt <= t).map(l => ({ kind: LEAD_TYPES[l.type], name: l.name, phone: l.phone, at: l.nextAt, lead: l })), ...openC.filter(c => c.nextAt && c.nextAt <= t).map(c => ({ kind: STAGES[c.stage], name: c.name, phone: c.phone, at: c.nextAt, href: `#/crm?id=${c.id}` }))].sort((a, b) => a.at.localeCompare(b.at));
  out.visit = L.filter(l => l.type === 'visit' && l.status === 'confirm' && l.detail?.slotDate === t);
  out.stale = openC.filter(c => c.stageAt && Date.now() - c.stageAt > 14 * DAY && !(c.nextAt && c.nextAt > t));
  out.want = []; for (const w of openL.filter(l => l.type === 'want')) { const m = cars.filter(v => isListed(v) && v.status === 'available').map(v => ({ v, m: matchWant(w.detail || {}, v) })).filter(x => x.m && x.m.why.length && x.m.miss.length === 0); if (m.length) out.want.push({ w, m }); }
  out.deal = openC.filter(c => ['deal', 'contract'].includes(c.stage));
  out.old = cars.filter(v => v.published && v.status === 'available' && Date.now() - (toMs(v.statusAt) || toMs(v.createdAt)) > staleDays * DAY);
  out.staleDays = staleDays;
  out.info = cars.filter(v => v.status !== 'sold' && (v.ev?.soh == null || v.condition?.accident?.v === 'unknown' || !v.cover));
  out.auction = A.filter(a => a.endAt && a.state !== 'excluded' && a.state !== 'bought' && +new Date(a.endAt) > Date.now() && +new Date(a.endAt) - Date.now() < DAY);
  return out;
}
export function detailBlocks(T) {
  const block = (title, rows, emptyText, to) => html`<section class="sec"><div class="sec__h"><h2>${title} <b class="cnt">${rows.length}</b></h2>${to ? html`<a class="link muted" href="${to}">전체 보기</a>` : ''}</div>${rows.length ? html`<ul class="todo">${rows.slice(0, 8)}</ul>` : html`<p class="muted">${emptyText}</p>`}</section>`;
  const leadRow = l => html`<li><button type="button" data-lead="${l.id}"><b>${l.name}</b> <span class="tag">${LEAD_TYPES[l.type]}</span> ${l.detail?.topic || detailText(l) || ''}<small>${dateText(l.createdAt)} ${phone(l.phone)}</small></button></li>`;
  return html`<div class="cols">${block('미응답 문의', T.fresh.map(leadRow), '새 문의가 없습니다.')}
      ${block('오늘 연락 예정', T.call.map(x => html`<li>${x.lead ? html`<button type="button" data-lead="${x.lead.id}">` : html`<a href="${x.href}">`}<b>${x.name}</b> <span class="tag">${x.kind}</span><small>${x.at} ${phone(x.phone)}</small>${x.lead ? html`</button>` : html`</a>`}</li>`), '예정된 연락이 없습니다.')}
      ${block('오늘 방문 예정', T.visit.map(l => html`<li><button type="button" data-lead="${l.id}"><b>${l.detail.slotTime} ${l.name}</b> ${l.vehicleName || ''}<small>${l.detail.kind || ''} ${phone(l.phone)}</small></button></li>`), '오늘 확정된 방문이 없습니다.', '#/booking')}
      ${block('희망 차량과 맞는 매물', T.want.map(x => html`<li><button type="button" data-lead="${x.w.id}"><b>${x.w.name}</b> ${x.m.map(y => fullName(y.v)).join(', ')}<small>${x.m[0].m.why.join(', ')}</small></button></li>`), '조건이 맞는 판매 차량이 없습니다.', '#/customers/want')}
      ${block('2주 넘게 진행이 없는 고객', T.stale.map(c => html`<li><a href="#/crm?id=${c.id}"><b>${c.name}</b> <span class="tag">${STAGES[c.stage]}</span><small>${Math.floor((Date.now() - c.stageAt) / DAY)}일째</small></a></li>`), '오래 멈춘 상담이 없습니다.')}
      ${block('계약·출고 예정', T.deal.map(c => html`<li><a href="#/crm?id=${c.id}"><b>${c.name}</b> <span class="tag">${STAGES[c.stage]}</span></a></li>`), '예정된 계약이 없습니다.')}
      ${block(`${T.staleDays}일 넘게 판매 중인 차량`, T.old.map(v => html`<li><a href="#/vehicles/${v.id}"><b>${fullName(v)}</b> ${man(v.price)}<small>${v.stockNo}</small></a></li>`), '장기 판매 차량이 없습니다.', '#/vehicles/perf')}
      ${block('정보 확인이 필요한 차량', T.info.map(v => html`<li><a href="#/vehicles/${v.id}"><b>${fullName(v)}</b><small>${[!v.cover && '사진', v.ev?.soh == null && '배터리 진단', v.condition?.accident?.v === 'unknown' && '사고 이력'].filter(Boolean).join(', ')} 없음</small></a></li>`), '빠진 정보가 없습니다.')}
      ${block('24시간 안에 마감되는 매입 후보', T.auction.map(a => html`<li><a href="#/radar?id=${a.id}"><b>${a.model} ${a.trim || ''}</b><small>${new Date(a.endAt).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })} 마감</small></a></li>`), '마감 임박 매물이 없습니다.', '#/radar/closing')}</div>`;
}
// 문의를 누르면 상담 내용을 연다
export function bindLeads(box, T, alive) {
  const nop = () => dispatchEvent(new HashChangeEvent('hashchange'));
  const all = [...T.fresh, ...T.call.map(x => x.lead).filter(Boolean), ...T.visit, ...T.want.map(x => x.w)];
  box.addEventListener('click', e => { const b = e.target.closest('[data-lead]'); if (b) openLead(all.find(l => l.id === b.dataset.lead), () => alive() && nop()); });
}
export default async function (box, { label, alive }) {
  const T = await tasks();
  set(box, html`${head(label, '실제 접수와 기록에서 계산합니다. 고객에게 자동으로 발송되는 메시지는 없습니다.')}
    ${kpis([['미응답 문의', T.fresh.length, '#/customers/buy'], ['오늘 연락', T.call.length, '#/crm'], ['오늘 방문', T.visit.length, '#/booking'], ['계약·출고 예정', T.deal.length, '#/crm'], ['마감 임박 매물', T.auction.length, '#/radar/closing']])}
    ${detailBlocks(T)}`);
  bindLeads(box, T, alive);
}
