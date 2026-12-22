// 고객 관리(CRM): 진행 단계, 상담 기록, 추천·예약·거래를 한 고객으로 모은다
import { $, $$, html, raw, set, toMs, dateText, man, toast } from '../../js/core/util.js';
import { STAGES, TESLA, LEAD_TYPES, LEAD_STATUS, fullName, isListed } from '../../js/core/model.js';
import * as api from './api.js';
import * as S from './suite.js';
import { list, listLeads, remove, today } from './data.js';
import { head, empty, table, act, formBox, modal, confirmBox, busy } from './kit.js';
import { opts } from './ui.js';
import { phone, detailText, openLead } from './customers.js';
import { proposalLink } from './proposals.js';
import { matchWant } from '../../js/core/calc.js';

const PURPOSE = ['첫 테슬라', '출퇴근', '가족용', '기존 차량 교체', '장거리', '경제성', '퍼포먼스', '기타'], SOURCE = ['유튜브', '카카오톡', '문자', '전화', '소개', '홈페이지', '방문', '기타'], METHOD = ['전화', '카카오톡', '문자', '방문', '기타'];
const OPEN = s => !['delivered', 'closed'].includes(s);
const digits = p => String(p || '').replace(/\D/g, '');
const fields = (c, all) => [{ k: 'name', label: '이름 또는 관리용 별칭', req: 1, max: 40 }, { k: 'phone', label: '연락처', check: v => { const d = digits(v); if (!d) return ''; if (!/^\d{9,12}$/.test(d)) return '연락처를 확인해 주세요.'; const x = all.find(y => y.id !== c?.id && digits(y.phone) === d); return x ? `같은 연락처의 고객이 있습니다: ${x.name}` : ''; } },
  { k: 'source', label: '유입 경로', type: 'select', first: '선택', opts: SOURCE }, { k: 'purpose', label: '구매 목적', type: 'select', first: '선택', opts: PURPOSE }, { k: 'model', label: '희망 모델', type: 'select', first: '상관없음', opts: Object.keys(TESLA) }, { k: 'trim', label: '희망 등급' }, { k: 'budget', label: '예산', type: 'num', unit: '만원' }, { k: 'year', label: '희망 연식(이후)', type: 'num', unit: '년' }, { k: 'timing', label: '구매 희망 시기', type: 'select', first: '선택', opts: ['바로', '1개월 이내', '3개월 이내', '6개월 이내', '천천히'] }, { k: 'owner', label: '담당 딜러' }, { k: 'nextAt', label: '다음 연락일', type: 'date' }, { k: 'memo', label: '내부 메모', type: 'area', rows: 3 }];

export default async function (box, { label, q, alive }) {
  let C, L, P, fin, vs, view = innerWidth < 900 ? 'list' : 'board', f = 'open', text = '';
  const load = async () => { [C, L, P, fin, vs] = await Promise.all([list('customers'), listLeads(), S.listProposals().catch(() => []), list('vehicleFinance'), api.listVehicles()]); C.sort((a, b) => toMs(b.updatedAt) - toMs(a.updatedAt)); };
  await load(); const reload = async () => { await load(); if (alive()) draw(); };
  const leadsOf = c => L.filter(l => (c.leadIds || []).includes(l.id) || (digits(c.phone) && l.phone === digits(c.phone)));
  const orphan = () => { const seen = new Set(C.map(c => digits(c.phone)).filter(Boolean)), ids = new Set(C.flatMap(c => c.leadIds || [])), M = new Map(); L.filter(l => l.type !== 'sell' && !seen.has(l.phone) && !ids.has(l.id)).forEach(l => M.has(l.phone) || M.set(l.phone, l)); return [...M.values()]; };
  const dealsOf = c => { const ids = leadsOf(c).map(l => l.id); return fin.filter(x => x.customerId === c.id || (x.buyerLeadId && ids.includes(x.buyerLeadId))); };
  const setStage = (c, s, why) => act(() => S.saveCustomer(c.id, { stage: s, stageAt: Date.now() }, { text: `단계 변경: ${STAGES[c.stage] || '-'} → ${STAGES[s]}${why ? `\n${why}` : ''}`, kind: 'stage', from: c.stage, to: s }), `${STAGES[s]}(으)로 변경했습니다`);
  const addFrom = l => S.saveCustomer(null, { name: l.name, phone: l.phone, source: l.origin === 'admin' ? l.channel || '기타' : /youtube/i.test(l.src?.source || l.src?.ref || '') ? '유튜브' : /kakao/i.test(l.src?.source || l.src?.ref || '') ? '카카오톡' : '홈페이지', stage: l.type === 'visit' ? 'visit' : 'new', model: l.detail?.model || '', trim: l.detail?.trim || '', purpose: l.detail?.purpose || '', timing: l.detail?.timing || '', vehicleIds: l.vehicleId ? [l.vehicleId] : [], leadIds: [l.id], nextAt: l.nextAt || '' }, { text: `${LEAD_TYPES[l.type]} 접수에서 등록`, kind: 'create' });
  async function edit(c) { const o = await formBox({ title: c ? '고객 정보 수정' : '고객 등록', sub: '업무에 필요하지 않은 개인정보는 적지 마세요.', data: c || {}, fields: fields(c, C) }); if (!o) return; o.phone = digits(o.phone); if (await act(() => S.saveCustomer(c?.id, c ? o : { ...o, stage: 'new', vehicleIds: [], leadIds: [] }, { text: c ? '고객 정보 수정' : '직접 등록', kind: 'edit' }), '저장했습니다')) { await reload(); if (c) detail(C.find(x => x.id === c.id)); } }
  function detail(c) {
    const ls = leadsOf(c), pr = P.filter(p => p.note.customerId === c.id), dl = dealsOf(c), V = id => vs.find(v => v.id === id);
    const fit = OPEN(c.stage) && (c.model || c.budget) ? vs.filter(v => isListed(v) && v.status === 'available').map(v => ({ v, m: matchWant({ model: c.model, trim: c.trim, budget: c.budget, year: c.year }, v) })).filter(x => x.m && x.m.fit > 0).sort((a, b) => b.m.fit - a.m.fit).slice(0, 3) : [];
    const d = modal(html`<div class="modal__in crm"><div class="crm__h"><div><h2>${c.name}</h2><p>${c.phone ? html`<a class="link" href="tel:${c.phone}">${phone(c.phone)}</a>` : html`<span class="muted">연락처 없음</span>`} <span class="muted">${[c.source, c.owner && `담당 ${c.owner}`].filter(Boolean).join(', ')}</span></p></div><label class="f"><span>진행 단계</span><select id="stg">${opts(STAGES, c.stage)}</select></label></div>
      <dl class="lead-d"><dt>희망 조건</dt><dd>${[[c.model, c.trim].filter(Boolean).join(' '), c.budget && `예산 ${man(c.budget)}`, c.year && `${c.year}년 이후`, c.purpose, c.timing].filter(Boolean).join(', ') || '-'}</dd>${(c.vehicleIds || []).length ? html`<dt>관심 차량</dt><dd>${c.vehicleIds.map(V).filter(Boolean).map(v => html`<a class="link" href="#/vehicles/${v.id}">${fullName(v)}</a> `)}</dd>` : ''}<dt>다음 연락</dt><dd>${c.nextAt || '-'}</dd>${c.memo ? html`<dt>메모</dt><dd>${c.memo}</dd>` : ''}</dl>
      ${fit.length ? html`<h3>조건에 맞는 판매 차량</h3>${fit.map(x => html`<p><a class="link" href="#/vehicles/${x.v.id}">${fullName(x.v)}</a> ${man(x.v.price)} <span class="muted">${x.m.why.join(', ')}${x.m.miss.length ? ` / 다름: ${x.m.miss.join(', ')}` : ''}</span></p>`)}<p><a class="btn" href="#/proposals?new=1&customer=${c.id}&v=${fit.map(x => x.v.id).join(',')}">이 차량으로 추천 페이지 만들기</a></p>` : html`<p><a class="btn" href="#/proposals?new=1&customer=${c.id}">추천 페이지 만들기</a></p>`}
      ${pr.length ? html`<h3>전달한 추천</h3>${pr.map(p => html`<p><a class="link" href="#/proposals?id=${p.id}">${p.title || '제목 없음'}</a> <span class="muted">${p.items.length}대, ${p.note.sentAt ? `전달 ${new Date(p.note.sentAt).toLocaleDateString('ko-KR')}` : '전달 기록 없음'}</span></p>`)}` : ''}
      ${ls.length ? html`<h3>접수와 예약</h3>${ls.map(l => html`<p><span class="tag">${LEAD_TYPES[l.type]}</span> ${l.detail?.kind || ''} ${detailText(l)} <span class="muted">${LEAD_STATUS[l.type][l.status]}, ${dateText(l.createdAt)}</span> <button class="link linkb" type="button" data-lead="${l.id}">열기</button></p>`)}` : ''}
      ${dl.length ? html`<h3>거래</h3>${dl.map(x => html`<p><a class="link" href="#/vehicles/${x.id}">${x.name || fullName(V(x.id) || {})}</a> <span class="muted">${[x.contractDate && `계약 ${x.contractDate}`, x.saleDate && `출고 ${x.saleDate}`, x.salePrice != null && man(x.salePrice)].filter(Boolean).join(', ')}</span></p>`)}` : ''}
      <h3>상담 기록</h3><form id="lg" class="grid grid--2"><label class="f"><span>수단</span><select name="m">${opts(METHOD)}</select></label><label class="f"><span>상담 차량</span><select name="v">${opts({ '': '없음', ...Object.fromEntries(vs.filter(v => !v.isTest && !v.deletedAt && v.status !== 'sold').map(v => [v.id, `${fullName(v)} (${v.stockNo})`])) })}</select></label><label class="f f--w"><span>요청 사항과 결과</span><textarea name="t" rows="2" required></textarea></label><label class="f"><span>다음 연락일</span><input type="date" name="n" value="${c.nextAt || ''}"></label><div class="f" style="align-self:end"><button class="btn btn--main">기록</button></div></form>
      ${(c.log || []).length ? html`<div class="log">${[...c.log].reverse().slice(0, 40).map(x => html`<p>${x.method ? html`<b>${x.method}</b> ` : ''}${x.text}<small>${new Date(x.at).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })} ${x.by}</small></p>`)}</div>` : ''}
      <div class="modal__btns"><button class="btn btn--bad" type="button" id="dx" style="margin-right:auto">삭제</button><button class="btn" type="button" id="ed">정보 수정</button><button class="btn" type="button" data-close>닫기</button></div></div>`, 'modal--wide');
    $('#stg', d).onchange = async e => { const s = e.target.value; if (s === 'contract' && !await confirmBox('계약 완료로 변경', '실제로 계약이 체결된 경우에만 변경하세요. 차량 판매 상태와 판매 정보는 판매 관리에서 따로 기록합니다.', '변경')) { e.target.value = c.stage; return; } if (await setStage(c, s)) { c.stage = s; reload(); } };
    $('#lg', d).onsubmit = async e => { e.preventDefault(); const x = e.target, t = x.t.value.trim(); if (!t) return; const v = V(x.v.value); if (await act(() => S.saveCustomer(c.id, { nextAt: x.n.value, ...(v && !(c.vehicleIds || []).includes(v.id) ? { vehicleIds: [...(c.vehicleIds || []), v.id] } : {}), ...(c.stage === 'new' ? { stage: 'talk', stageAt: Date.now() } : {}) }, { text: `${v ? `[${fullName(v)}] ` : ''}${t}`, method: x.m.value, vehicleId: v?.id || '', kind: 'talk' }), '기록했습니다')) { d.close(); await reload(); detail(C.find(y => y.id === c.id)); } };
    $('#ed', d).onclick = () => { d.close(); edit(c); };
    $('#dx', d).onclick = async () => { if (await confirmBox('고객 삭제', `${c.name} 고객의 정보와 상담 기록을 영구 삭제합니다. 홈페이지 접수 내역은 따로 남으며 접수 화면에서 삭제합니다.`, '영구 삭제', true) && await act(async () => { await remove('customers', c.id); await S.audit('customer-delete', '고객 삭제'); }, '삭제했습니다')) { d.close(); reload(); } };
    d.addEventListener('click', e => { const l = e.target.closest('[data-lead]'); if (l) { d.close(); openLead(L.find(y => y.id === l.dataset.lead), reload); } else if (e.target.closest('a[href^="#"]')) d.close(); });
  }
  const cardOf = c => html`<article class="kc" data-id="${c.id}" draggable="true" tabindex="0"><b>${c.name}</b><p>${[c.model, c.budget && man(c.budget), c.purpose].filter(Boolean).join(', ') || '조건 미입력'}</p><small class="${c.nextAt && c.nextAt <= today() && OPEN(c.stage) ? 'warn' : 'muted'}">${c.nextAt ? `다음 연락 ${c.nextAt}` : c.stageAt ? `${Math.floor((Date.now() - c.stageAt) / 864e5)}일째` : ''}</small></article>`;
  // 단계별 칸 또는 목록. 검색할 때는 이 부분만 다시 그린다(입력칸을 다시 만들면 한글 조합이 끊긴다)
  function listV() {
    const w = text.toLowerCase().replace(/[\s-]/g, ''), hit = c => !w || `${c.name}${c.phone || ''}${c.model || ''}${c.memo || ''}${c.purpose || ''}`.toLowerCase().replace(/[\s-]/g, '').includes(w), T = { open: '진행 중', due: '오늘 연락', ...STAGES, all: '전체' }, inT = (c, k) => k === 'all' || (k === 'open' ? OPEN(c.stage) : k === 'due' ? OPEN(c.stage) && c.nextAt && c.nextAt <= today() : c.stage === k);
    return html`${view === 'board' ? html`<div class="kb">${Object.entries(STAGES).map(([k, l]) => { const r = C.filter(c => c.stage === k && hit(c)); return html`<section class="kb__c" data-stage="${k}" aria-label="${l}"><h2>${l} <b>${r.length}</b></h2>${r.slice(0, 30).map(cardOf)}</section>`; })}</div>`
        : html`<div class="tabs" role="group" aria-label="단계">${Object.entries(T).map(([k, l]) => html`<button type="button" data-f="${k}" aria-pressed="${f === k}">${l} <b>${C.filter(c => inT(c, k)).length}</b></button>`)}</div><div class="sec">${table([{ t: '고객', nw: 1 }, '단계', '희망 조건', { t: '다음 연락', nw: 1 }, '유입', { t: '최근 변경', nw: 1 }, ''], C.filter(c => inT(c, f) && hit(c)).map(c => ({ id: c.id, cells: [html`<b>${c.name}</b><small>${phone(c.phone)}</small>`, html`<select data-st aria-label="${c.name} 단계">${opts(STAGES, c.stage)}</select>`, [c.model, c.budget && man(c.budget), c.purpose].filter(Boolean).join(', ') || '-', c.nextAt || '-', c.source || '-', dateText(c.updatedAt), html`<button class="btn" type="button" data-open>열기</button>`] })), { empty: empty(C.length ? '해당하는 고객이 없습니다' : '등록한 고객이 없습니다') })}</div>`}`;
  }
  const drawList = () => set($('#crmList', box), listV());
  function draw() {
    const O = orphan();
    set(box, html`${head(label, '상담 단계와 실제 계약을 구분해 관리합니다.', html`<div class="seg" role="group" aria-label="보기"><button type="button" data-view="board" aria-pressed="${view === 'board'}">단계별</button><button type="button" data-view="list" aria-pressed="${view === 'list'}">목록</button></div><button class="btn btn--main" type="button" id="add">고객 등록</button>`)}
      ${O.length ? html`<p class="note">홈페이지 접수 중 고객으로 등록하지 않은 ${O.length}명이 있습니다. <button class="btn" type="button" id="imp">고객으로 등록</button></p>` : ''}
      <div class="tools"><label class="search"><span class="sr">검색</span><input id="q" type="search" placeholder="이름, 연락처, 모델, 메모" value="${text}"></label></div>
      <div id="crmList">${listV()}</div>`);
    $('#add', box).onclick = () => edit(null); const im = $('#imp', box); if (im) im.onclick = e => busy(e.currentTarget, '등록 중', async () => { if (await act(async () => { for (const l of O) await addFrom(l); }, `${O.length}명을 등록했습니다`)) reload(); });
    $('#q', box).oninput = e => { text = e.target.value; drawList(); };
  }
  const X = e => C.find(c => c.id === e.target.closest('[data-id]')?.dataset.id); let drag = null;
  box.addEventListener('click', e => { const v = e.target.closest('[data-view]'); if (v) { view = v.dataset.view; return draw(); } const t = e.target.closest('[data-f]'); if (t) { f = t.dataset.f; return draw(); } if (e.target.closest('[data-open]') || e.target.closest('.kc')) detail(X(e)); });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.kc')) detail(X(e)); });
  box.addEventListener('change', async e => { if ('st' in e.target.dataset) { const c = X(e); await setStage(c, e.target.value); reload(); } });
  box.addEventListener('dragstart', e => { drag = X(e); e.target.classList?.add('is-drag'); }); box.addEventListener('dragend', e => { e.target.classList?.remove('is-drag'); $$('.kb__c', box).forEach(k => k.classList.remove('is-over')); });
  box.addEventListener('dragover', e => { const k = e.target.closest('[data-stage]'); if (k && drag) { e.preventDefault(); $$('.kb__c', box).forEach(x => x.classList.toggle('is-over', x === k)); } });
  box.addEventListener('drop', async e => { const k = e.target.closest('[data-stage]'); if (!k || !drag) return; e.preventDefault(); const c = drag; drag = null; if (c.stage !== k.dataset.stage) { await setStage(c, k.dataset.stage); reload(); } });
  draw(); if (q.get('id')) { const c = C.find(x => x.id === q.get('id')); if (c) detail(c); }
  // HOME의 '고객 등록'에서 온 경우: 등록 창을 열고 주소에서 표시를 지운다
  if (q.get('new')) { history.replaceState(null, '', '#/crm'); edit(null); }
}
