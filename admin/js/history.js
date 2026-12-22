// 고객 이력: 연락처가 같은 상담을 한 고객으로 묶고 계약·출고 차량을 연결한다
import { $, html, set, toMs, dateText } from '../../js/core/util.js';
import { LEAD_TYPES, LEAD_STATUS, fullName } from '../../js/core/model.js';
import { listLeads, list } from './data.js';
import * as api from './api.js';
import { head, empty, table, modal } from './kit.js';
import { openLead, phone, detailText } from './customers.js';

export default async function (box, { label, alive }) {
  const [leads, fin, vs] = await Promise.all([listLeads(), list('vehicleFinance'), api.listVehicles()]);
  const M = new Map(); leads.forEach(l => { const k = l.phone; if (!M.has(k)) M.set(k, { phone: k, name: l.name, leads: [], cars: [] }); M.get(k).leads.push(l); });
  const byLead = new Map(leads.map(l => [l.id, l.phone]));
  for (const f of fin) for (const [key, word] of [['buyerLeadId', '구매'], ['sellerLeadId', '매도']]) { const c = M.get(byLead.get(f[key])); const v = vs.find(x => x.id === f.id); if (c && v) c.cars.push({ word, name: fullName(v), id: v.id, date: key === 'buyerLeadId' ? f.saleDate : f.purchaseDate }); }
  const rows = [...M.values()]; let text = '';
  set(box, html`${head(label, '같은 연락처의 상담, 방문, 계약을 한 고객으로 모아 봅니다.')}<div class="tools"><label class="search"><span class="sr">검색</span><input id="q" type="search" placeholder="이름, 연락처"></label></div><div class="sec" id="list"></div>`);
  const draw = () => {
    const w = text.replace(/[\s-]/g, ''), R = rows.filter(c => !w || (c.name + c.phone).includes(w));
    set($('#list', box), table([{ t: '고객', nw: 1 }, '상담', { t: '마지막 접수', nw: 1 }, { t: '진행 중', n: 1 }, '거래 차량', ''], R.map(c => ({ id: c.phone, cells: [html`<b>${c.name}</b><small>${phone(c.phone)}</small>`, Object.keys(LEAD_TYPES).filter(t => c.leads.some(l => l.type === t)).map(t => `${LEAD_TYPES[t]} ${c.leads.filter(l => l.type === t).length}`).join(', '), dateText(c.leads[0].createdAt), c.leads.filter(l => !['done', 'lost'].includes(l.status)).length || '-', c.cars.length ? c.cars.map(x => html`${x.name} <span class="muted">${x.word} ${x.date || ''}</span><br>`) : '-', html`<button class="btn" type="button" data-c="${c.phone}">이력</button>`] })), { empty: empty(rows.length ? '검색 결과가 없습니다' : '등록된 고객이 없습니다', rows.length ? '' : '상담이 접수되면 고객 이력이 만들어집니다.') }));
  };
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-c]'); if (!b) return; const c = M.get(b.dataset.c);
    const d = modal(html`<div class="modal__in"><h2>${c.name}</h2><p><a class="link" href="tel:${c.phone}">${phone(c.phone)}</a></p>
      ${c.cars.map(x => html`<p><a class="link" href="#/vehicles/${x.id}">${x.name}</a> ${x.word} ${x.date || ''}</p>`)}
      <div class="log">${[...c.leads].sort((a, z) => toMs(z.createdAt) - toMs(a.createdAt)).map(l => html`<div><b>${LEAD_TYPES[l.type]}</b> <span class="tag">${LEAD_STATUS[l.type][l.status]}</span> ${detailText(l)}<small>${dateText(l.createdAt)} <button class="link" style="border:0;background:none;padding:0" type="button" data-l="${l.id}">열기</button></small></div>`)}</div>
      <div class="modal__btns"><button class="btn" type="button" data-close>닫기</button></div></div>`, 'modal--form');
    d.addEventListener('click', ev => { const l = ev.target.closest('[data-l]'); if (l) { d.close(); openLead(leads.find(x => x.id === l.dataset.l), () => alive() && dispatchEvent(new HashChangeEvent('hashchange'))); } else if (ev.target.closest('a[href^="#"]')) d.close(); });
  });
  $('#q', box).oninput = e => { text = e.target.value; draw(); };
  draw();
}
