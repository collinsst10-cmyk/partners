// 상담 접수 관리. 고객 접수와 관리자가 직접 등록한 상담이 같은 원본을 쓴다
import { $, $$, html, set, toMs, dateText, toast } from '../../js/core/util.js';
import { LEAD_TYPES, LEAD_STATUS, TESLA, fullName } from '../../js/core/model.js';
import * as api from './api.js';
import { listLeads, addLead, updateLead, removeLead } from './data.js';
import { head, empty, table, formBox, act, confirmBox, modal, busy } from './kit.js';
import { hydrate, opts } from './ui.js';
import { track } from './guide.js';
import { srcName } from './names.js';

export const phone = p => String(p || '').replace(/^(02|\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');
const OPEN = s => !['done', 'lost'].includes(s);
export const detailText = l => { const d = l.detail || {}; return [l.vehicleName, [d.model, d.trim].filter(Boolean).join(' '), d.year && (/^\d+$/.test(d.year) ? `${d.year}년` : d.year), d.km && (/^\d+$/.test(d.km) ? `${Number(d.km).toLocaleString()}km` : d.km), d.budget, d.price && `희망 ${Number(d.price).toLocaleString()}만원`, d.accident, d.visitDate && `${d.visitDate} ${d.visitTime || ''}`, d.summary].filter(Boolean).join(', '); };
const srcText = l => l.origin === 'admin' ? '직접 등록' : srcName(l.src);

// 방문 일정: 확정한 날짜·시간이 있으면 그것을, 없으면 고객 희망 일정을 보인다
const dayV = l => l.detail?.slotDate || l.detail?.visitDate || '', timeV = l => (l.detail?.slotDate ? l.detail.slotTime : l.detail?.visitTime) || '';

export async function openLead(l, reload) {
  const S = LEAD_STATUS[l.type], photos = +(l.detail?.photos || 0);
  const d = modal(html`<div class="modal__in"><h2>${l.name} <span class="tag">${LEAD_TYPES[l.type]}</span></h2>
    <p><a class="link" href="tel:${l.phone}">${phone(l.phone)}</a> <span class="muted">${new Date(toMs(l.createdAt)).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}, ${srcText(l)}</span></p>
    <dl class="lead-d"><dt>신청 번호</dt><dd>${l.id.slice(0, 8).toUpperCase()}</dd>${l.detail?.kind || l.detail?.topic ? html`<dt>구분</dt><dd>${[l.detail.kind, l.detail.topic].filter(Boolean).join(': ')}</dd>` : ''}${l.detail?.slotDate ? html`<dt>확정 일정</dt><dd>${l.detail.slotDate} ${l.detail.slotTime}</dd>` : ''}${[l.detail?.purpose, l.detail?.timing, l.detail?.color, l.detail?.options].some(Boolean) ? html`<dt>조건</dt><dd>${[l.detail.purpose, l.detail.timing, l.detail.color, l.detail.options].filter(Boolean).join(', ')}</dd>` : ''}${detailText(l) ? html`<dt>내용</dt><dd>${detailText(l)}</dd>` : ''}${l.message ? html`<dt>문의</dt><dd>${l.message}</dd>` : ''}${l.aiNote?.need ? html`<dt>AI 통화 포인트</dt><dd>${[l.aiNote.need, ...(l.aiNote.first || [])].join(' · ')}</dd>` : ''}${l.origin === 'web' ? html`<dt>동의</dt><dd>개인정보 동의 (${l.consentVer})</dd>` : ''}</dl>
    ${photos ? html`<div class="lead-pics">${Array.from({ length: photos }, (_, i) => html`<img data-path="leads/${l.id}/${i}.jpg" alt="고객 차량 사진 ${i + 1}">`)}</div>` : ''}
    <div id="flow"></div>
    <div class="grid grid--2"><label class="f"><span>진행 상태</span><select id="st">${opts(S, l.status)}</select></label><label class="f"><span>다음 연락일</span><input type="date" id="nx" value="${l.nextAt || ''}"></label></div>
    <label class="f"><span>상담 기록</span><textarea id="nt" rows="2" placeholder="통화 내용, 다음 할 일"></textarea></label>
    ${(l.log || []).length ? html`<div class="log">${[...l.log].reverse().map(x => html`<p>${x.text}<small>${new Date(x.at).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })} ${x.by}</small></p>`)}</div>` : ''}
    <div class="modal__btns"><button class="btn btn--bad" type="button" id="dl" style="margin-right:auto">삭제</button><button class="btn" type="button" data-close>닫기</button><button class="btn btn--main" type="button" id="sv">저장</button></div></div>`, 'modal--form');
  hydrate(d);
  // 진행 순서: 지난 단계는 체크, 지금 단계는 진하게, 다음 단계는 희미하게
  const main = Object.keys(S).filter(k => k !== 'lost');
  const flow = () => { const at = main.indexOf($('#st', d).value); set($('#flow', d), track(main.map((k, i) => ({ label: S[k], state: i < at || at === main.length - 1 ? 'done' : i === at ? 'now' : 'todo' })), '진행 순서')); };
  $('#st', d).onchange = flow; flow();
  $('#sv', d).onclick = e => busy(e.currentTarget, '저장 중', async () => {
    const s = $('#st', d).value, nt = $('#nt', d).value.trim(), nx = $('#nx', d).value;
    const note = [s !== l.status ? `상태 변경: ${S[l.status]} → ${S[s]}` : '', nt].filter(Boolean).join('\n');
    // 취소된 예약의 시간은 다시 열어 둔다
    if (l.type === 'visit' && s === 'lost' && (l.detail?.slotDate || /^\d\d:\d\d$/.test(l.detail?.visitTime || ''))) { const { bookLead } = await import('./suite.js'); if (await act(() => bookLead(l, null, { status: s, nextAt: nx }, note || '예약 취소'), '저장했습니다. 예약 시간이 다시 열립니다')) { d.close(); reload(); } return; }
    // 예약 확정은 날짜·시간이 있어야 하고, 그 시간을 고객 화면에서 닫아야 한다(예약 화면의 '확정'과 같은 처리)
    if (l.type === 'visit' && s === 'confirm' && l.status !== 'confirm') {
      const dd = l.detail || {}, day = dd.slotDate || dd.visitDate || '', t = dd.slotTime || dd.visitTime || '';
      if (!/^\d{4}-\d\d-\d\d$/.test(day) || !/^\d\d:\d\d$/.test(t)) return toast('방문 시간이 정해지지 않았습니다. 상담문의 › 방문 예약에서 시간을 골라 확정해 주세요', 'bad');
      const { bookLead } = await import('./suite.js');
      if (await act(() => bookLead(l, { d: day, t }, { status: s, nextAt: nx }, note), `${day} ${t} 예약을 확정했습니다. 고객에게는 직접 연락해 주세요`)) { d.close(); reload(); } return;
    }
    if (await act(() => updateLead(l.id, { status: s, nextAt: nx }, note), '저장했습니다')) { d.close(); reload(); }
  });
  $('#dl', d).onclick = async () => { if (await confirmBox('상담 삭제', `${l.name} 고객의 이 상담과 첨부 사진을 영구 삭제합니다. 되돌릴 수 없습니다.`, '영구 삭제', true) && await act(() => removeLead(l.id, photos), '삭제했습니다')) { d.close(); reload(); } };
}
export async function newLead(type, reload, vehicles) {
  const V = (vehicles || await api.listVehicles()).filter(v => !v.deletedAt && !v.isTest);
  const F = { buy: [{ k: 'vehicleId', label: '관심 차량', type: 'select', first: '선택 안 함', opts: Object.fromEntries(V.filter(v => v.status !== 'sold').map(v => [v.id, `${fullName(v)} (${v.stockNo})`])), w: 1 }],
    sell: [{ k: 'model', label: '모델', type: 'select', first: '선택', opts: Object.keys(TESLA) }, { k: 'trim', label: '등급' }, { k: 'year', label: '연식' }, { k: 'km', label: '주행거리(km)' }, { k: 'price', label: '희망 가격(만원)' }],
    visit: [{ k: 'visitDate', label: '방문일', type: 'date', req: 1 }, { k: 'visitTime', label: '시간' }], want: [{ k: 'model', label: '모델', type: 'select', first: '선택', opts: Object.keys(TESLA), req: 1 }, { k: 'trim', label: '등급' }, { k: 'budget', label: '예산' }, { k: 'year', label: '연식 조건' }] }[type];
  const r = await formBox({ title: `${LEAD_TYPES[type]} 등록`, sub: '전화나 카카오톡으로 받은 상담을 기록합니다.', fields: [{ k: 'name', label: '이름', req: 1, max: 40 }, { k: 'phone', label: '연락처', req: 1, check: v => /^\d{9,12}$/.test(v.replace(/\D/g, '')) ? '' : '연락처를 확인해 주세요.' }, ...F, { k: 'channel', label: '상담 경로', type: 'select', opts: ['카카오톡', '전화', '방문', '유튜브', '소개', '기타'] }, { k: 'message', label: '내용', type: 'area' }] });
  if (!r) return;
  const detail = {}; F.forEach(f => { if (f.k !== 'vehicleId' && r[f.k]) detail[f.k] = ['km', 'price'].includes(f.k) ? r[f.k].replace(/\D/g, '') : r[f.k]; });
  const v = V.find(x => x.id === r.vehicleId);
  if (await act(() => addLead({ type, name: r.name, phone: r.phone.replace(/\D/g, ''), message: r.message, channel: r.channel, detail, src: { source: r.channel }, ...(v ? { vehicleId: v.id, vehicleName: `${fullName(v)} (${v.stockNo})` } : {}) }), '등록했습니다')) reload();
}

export default async function (box, { p, label, alive }) {
  const type = p.type, S = LEAD_STATUS[type]; let all = await listLeads(), f = 'open', text = '';
  const reload = async () => { all = await listLeads(); if (alive()) draw(); };
  set(box, html`${head(label, '', html`<button class="btn btn--main" type="button" id="add">${label} 등록</button>`)}
    <div class="tabs" role="group" aria-label="진행 상태" id="tabs"></div><div class="tools"><label class="search"><span class="sr">검색</span><input id="q" type="search" placeholder="이름, 연락처, 차량"></label></div><div class="sec" id="list"></div>`);
  function draw() {
    const rows = all.filter(l => l.type === type), T = { open: '진행 중', ...S, all: '전체' };
    const inT = (l, k) => k === 'all' || (k === 'open' ? OPEN(l.status) : l.status === k);
    set($('#tabs', box), html`${Object.entries(T).map(([k, l]) => html`<button type="button" data-f="${k}" aria-pressed="${f === k}">${l} <b>${rows.filter(x => inT(x, k)).length}</b></button>`)}`);
    const w = text.toLowerCase().replace(/[\s-]/g, ''), hay = l => `${l.name}${l.phone}${detailText(l)}${l.message || ''}`.toLowerCase().replace(/[\s-]/g, '');
    let L = rows.filter(l => inT(l, f) && (!w || hay(l).includes(w)));
    if (type === 'visit') L = L.sort((a, b) => (dayV(a) + timeV(a)).localeCompare(dayV(b) + timeV(b)));
    set($('#list', box), table(type === 'visit' ? [{ t: '방문일', nw: 1 }, { t: '고객', nw: 1 }, { t: '상태', nw: 1 }, '내용', { t: '접수', nw: 1 }, { t: '유입', nw: 1 }, ''] : [{ t: '접수', nw: 1 }, { t: '고객', nw: 1 }, { t: '상태', nw: 1 }, '내용', { t: '다음 연락', nw: 1 }, { t: '유입', nw: 1 }, ''], L.map(l => {
      const who = html`<b>${l.name}</b><small>${phone(l.phone)}</small>`, st = html`<span class="tag ${l.status === 'new' ? 'tag--new' : ''}">${S[l.status] || l.status}</span>`, d = html`${detailText(l) || '-'}${l.message ? html`<small>${l.message.slice(0, 60)}</small>` : ''}`, b = html`<button class="btn" type="button" data-open="${l.id}">열기</button>`;
      return { id: l.id, cells: type === 'visit' ? [html`<b>${dayV(l) || '-'}</b><small>${timeV(l)}</small>`, who, st, d, dateText(l.createdAt), srcText(l), b] : [dateText(l.createdAt), who, st, d, l.nextAt || '-', srcText(l), b] };
    }), { empty: empty(rows.length ? '해당하는 상담이 없습니다' : `접수된 ${label}이 없습니다`, rows.length ? '' : '고객이 홈페이지에서 접수하거나 직접 등록하면 이곳에 모입니다.') }));
  }
  box.addEventListener('click', e => { const t = e.target.closest('[data-f]'); if (t) { f = t.dataset.f; return draw(); } const o = e.target.closest('[data-open]'); if (o) openLead(all.find(l => l.id === o.dataset.open), reload); });
  $('#q', box).oninput = e => { text = e.target.value; draw(); };
  $('#add', box).onclick = () => newLead(type, reload);
  draw();
}
