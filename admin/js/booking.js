// 예약 및 방문 관리: 목록, 달력, 운영 시간
import { $, $$, html, raw, set, toast, dateText, toMs } from '../../js/core/util.js';
import { LEAD_STATUS } from '../../js/core/model.js';
import { bookingTimes, dayLabel, seoulToday } from '../../js/core/suite-api.js';
import * as S from './suite.js';
import { listLeads } from './data.js';
import { head, empty, table, act, sec, formBox, confirmBox, kpis } from './kit.js';
import { opts } from './ui.js';
import { openLead, newLead, phone } from './customers.js';

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const when = l => l.detail?.slotDate ? { d: l.detail.slotDate, t: l.detail.slotTime, fixed: true } : { d: l.detail?.visitDate || '', t: l.detail?.visitTime || '', fixed: false };
export default async function (box, { label, alive, q }) {
  let L, B, tab = 'cal', f = 'open', ym = seoulToday().slice(0, 7), sel = null; // v5.40 sel = 세부를 연 날(없으면 달력 전체)
  const load = async () => { [L, B] = await Promise.all([listLeads(), S.getBooking()]); L = L.filter(l => l.type === 'visit'); };
  await load(); const reload = async () => { await load(); if (alive()) draw(); };
  const St = LEAD_STATUS.visit, t0 = seoulToday();
  const F = { open: ['진행 중', l => !['done', 'lost', 'contract'].includes(l.status)], today: ['오늘 방문', l => when(l).d === t0 && l.status === 'confirm'], new: ['신규 요청', l => l.status === 'new'], confirm: ['예약 확정', l => l.status === 'confirm'], done: ['방문 완료', l => l.status === 'done'], follow: ['후속 상담 필요', l => l.status === 'follow' || (l.status === 'confirm' && when(l).d < t0)], lost: ['취소', l => l.status === 'lost'], all: ['전체', () => true] };
  async function decide(l) {
    const w = when(l), times = bookingTimes(B), o = await formBox({ title: l.status === 'confirm' ? '일정 변경' : '예약 확정', sub: `${l.name} ${phone(l.phone)}`, ok: l.status === 'confirm' ? '변경' : '확정', data: { d: w.d >= t0 ? w.d : t0, t: times.includes(w.t) ? w.t : '' }, fields: [{ k: 'd', label: '방문일', type: 'date', req: 1, check: v => v < t0 ? '지난 날짜입니다.' : '' }, { k: 't', label: '시간', type: 'select', first: '선택', opts: times, req: 1 }, { k: 'n', label: '메모', w: 1 }] });
    if (!o) return;
    if (await act(() => S.bookLead(l, { d: o.d, t: o.t }, { status: 'confirm' }, `${w.fixed ? `일정 변경: ${w.d} ${w.t} → ` : '예약 확정: '}${o.d} ${o.t}${o.n ? `\n${o.n}` : ''}`).catch(e => { if (e instanceof S.SlotTaken) toast(e.message, 'bad'); throw e; }), '예약을 확정했습니다. 고객에게는 직접 연락해 주세요')) reload();
  }
  const cancel = async l => { const o = await formBox({ title: '예약 취소', sub: `${l.name} ${when(l).d} ${when(l).t}`, ok: '취소 처리', fields: [{ k: 'n', label: '사유', w: 1, req: 1 }] }); if (o && await act(() => S.bookLead(l, null, { status: 'lost' }, `예약 취소: ${o.n}`), '취소했습니다. 예약 시간이 다시 열립니다')) reload(); };
  const done = async (l, s) => { if (await act(() => S.bookLead(l, l.detail?.slotDate ? { d: l.detail.slotDate, t: l.detail.slotTime } : null, { status: s }, `상태 변경: ${St[l.status]} → ${St[s]}`), '저장했습니다')) reload(); };
  const btns = l => html`<span class="ph__btns nw">${['new', 'follow'].includes(l.status) ? html`<button class="btn btn--main" type="button" data-a="ok">확정</button>` : ''}${l.status === 'confirm' ? html`<button class="btn" type="button" data-a="ok">변경</button><button class="btn" type="button" data-a="done">방문 완료</button>` : ''}${['new', 'confirm'].includes(l.status) ? html`<button class="btn" type="button" data-a="cancel">취소</button>` : ''}${l.status === 'done' ? html`<button class="btn" type="button" data-a="follow">후속 상담</button>` : ''}<button class="btn" type="button" data-a="open">열기</button></span>`;
  function listV() {
    const rows = L.filter(F[f][1]).sort((a, b) => (when(a).d + when(a).t).localeCompare(when(b).d + when(b).t));
    return html`${kpis([['오늘 방문', `${L.filter(F.today[1]).length}건`], ['신규 요청', `${L.filter(F.new[1]).length}건`], ['예약 확정', `${L.filter(F.confirm[1]).length}건`], ['후속 상담 필요', `${L.filter(F.follow[1]).length}건`]])}
      <div class="tabs" role="group" aria-label="상태">${Object.entries(F).map(([k, [l, fn]]) => html`<button type="button" data-f="${k}" aria-pressed="${f === k}">${l} <b>${L.filter(fn).length}</b></button>`)}</div>
      <div class="sec">${table([{ t: '일정', nw: 1 }, { t: '고객', nw: 1 }, '차량', { t: '상태', nw: 1 }, { t: '접수', nw: 1 }, ''], rows.map(l => { const w = when(l); return { id: l.id, cells: [html`<b>${w.d ? dayLabel(w.d) : '-'} ${w.t}</b><small>${w.fixed ? '확정 일정' : '고객 희망'}${l.detail?.kind ? `, ${l.detail.kind}` : ''}</small>`, html`<b>${l.name}</b><small><a class="link" href="tel:${l.phone}">${phone(l.phone)}</a></small>`, l.vehicleId ? html`<a class="link" href="#/vehicles/${l.vehicleId}">${l.vehicleName}</a>` : '-', html`<span class="tag ${l.status === 'new' ? 'tag--new' : ''}">${St[l.status] || l.status}</span>`, dateText(l.createdAt), btns(l)] }; }), { empty: empty('해당하는 예약이 없습니다') })}</div>`;
  }
  // v4.94 달력(기본): 왼쪽 한 달 달력 + 오른쪽 고른 날의 예약과 처리 버튼. PC에서는 화면 높이에 맞춰 한 화면에 들어간다
  const STC = { new: '요청', confirm: '확정', follow: '후속', done: '완료', contract: '계약' };
  function calV() {
    const [y, m] = ym.split('-').map(Number), first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), weeks = Math.ceil((first + new Date(Date.UTC(y, m, 0)).getUTCDate()) / 7);
    const A = L.filter(l => l.status !== 'lost' && when(l).d), on = d => A.filter(l => when(l).d === d).sort((a, b) => when(a).t.localeCompare(when(b).t));
    const cells = Array.from({ length: weeks * 7 }, (_, i) => new Date(Date.UTC(y, m - 1, 1 + i - first)).toISOString().slice(0, 10));
    const day = sel ? on(sel) : [], cnt = k => A.filter(l => l.status === k && when(l).d.startsWith(ym)).length;
    return html`<div class="bkc ${sel ? 'is-open' : ''}"><section class="bkm" aria-label="${y}년 ${m}월 예약 달력">
      <div class="bkm__h"><div class="bkm__nav"><button class="icon" type="button" data-m="-1" aria-label="이전 달"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h2>${y}년 ${m}월</h2><button class="icon" type="button" data-m="1" aria-label="다음 달"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>${ym !== t0.slice(0, 7) ? html`<button class="btn bkm__today" type="button" data-today>오늘</button>` : ''}</div>
        <p class="bkm__leg">${['new', 'confirm', 'done'].map(k => html`<span class="bk-st bk-st--${k}">${STC[k]} <b>${cnt(k)}</b></span>`)}</p></div>
      <div class="bkm__w">${DAYS.map((d, i) => html`<span class="${i === 0 ? 'is-sun' : ''}">${d}</span>`)}</div>
      <div class="bkm__g" style="--wk:${weeks}">${cells.map(d => { const r = on(d), out = !d.startsWith(ym); return html`<div class="bkd ${out ? 'is-out' : ''} ${d === t0 ? 'is-today' : ''} ${d === sel ? 'is-sel' : ''} ${d < t0 ? 'is-past' : ''}" data-day="${d}" role="button" tabindex="${out ? -1 : 0}" aria-pressed="${d === sel}" aria-label="${dayLabel(d)} 예약 ${r.length}건"><b>${+d.slice(8)}</b>${r.slice(0, 3).map(l => html`<span class="bke bk-st--${l.status}"><i></i><time>${when(l).t}</time>${l.name}${when(l).fixed ? '' : html`<small>요청</small>`}</span>`)}${r.length > 3 ? html`<small class="bkd__more">+${r.length - 3}건</small>` : ''}</div>`; })}</div></section>
      ${sel ? html`<aside class="bkp" aria-live="polite"><div class="bkp__h"><h2>${dayLabel(sel)}</h2><span class="muted">${sel === t0 ? '오늘 · ' : ''}${day.length}건</span><button class="icon bkp__x" type="button" data-close aria-label="세부 닫기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
        ${day.length ? html`<ul class="bkp__l">${day.map(l => { const w = when(l); return html`<li data-id="${l.id}"><div class="bkp__t"><b>${w.t || '시간 미정'}</b><span class="bk-st bk-st--${l.status}">${St[l.status] || l.status}</span></div>
          <p><b>${l.name}</b> <a class="link" href="tel:${l.phone}">${phone(l.phone)}</a></p>${l.vehicleId ? html`<p><a class="link" href="#/vehicles/${l.vehicleId}">${l.vehicleName}</a></p>` : ''}<small class="muted">${w.fixed ? '확정 일정' : '고객 희망'}${l.detail?.kind ? `, ${l.detail.kind}` : ''}</small>${btns(l)}</li>`; })}</ul>`
          : html`<p class="bkp__none">이날은 예약이 없습니다.</p>`}</aside>` : ''}</div>`;
  }
  function setV() {
    return html`${sec('예약 시간', html`<label class="sw"><input type="checkbox" data-b="on" ${B.on ? raw('checked') : ''}><i></i><span>고객이 날짜와 시간을 골라 예약 요청</span></label><p class="muted">꺼져 있으면 고객은 희망일과 오전·오후만 남깁니다. 고객 화면의 온라인 접수가 켜져 있어야 합니다.</p>
      <fieldset class="dayset"><legend class="muted">운영 요일</legend>${DAYS.map((d, i) => html`<label class="chk"><input type="checkbox" data-day="${i}" ${B.days.includes(i) ? raw('checked') : ''}> ${d}</label>`)}</fieldset>
      <div class="grid"><label class="f"><span>시작</span><input type="time" data-b="from" value="${B.from}"></label><label class="f"><span>종료</span><input type="time" data-b="to" value="${B.to}"></label><label class="f"><span>간격(분)</span><select data-b="step">${opts([30, 60, 90, 120], B.step)}</select></label><label class="f"><span>최소 며칠 뒤부터</span><select data-b="lead">${opts([0, 1, 2, 3], B.lead)}</select></label><label class="f"><span>최대 며칠 뒤까지</span><select data-b="horizon">${opts([7, 14, 21, 30, 60], B.horizon)}</select></label><label class="f f--w"><span>휴무일</span><input data-b="closed" value="${B.closed.join(', ')}" placeholder="2026-12-25, 2027-01-01"></label></div>
      <label class="sw"><input type="checkbox" data-b="testDrive" ${B.testDrive ? raw('checked') : ''}><i></i><span>시승 요청 받기</span></label><p class="muted">시승은 보험과 임시운행 등 필요한 조건을 확인한 뒤 켜 주세요.</p><button class="btn btn--main" type="button" id="bs">저장</button>`)}`;
  }
  const draw = () => {
    box.classList.toggle('fit', tab === 'cal');
    // v5.40 제목만 두고, 보기 전환(달력·목록·운영 시간)은 제목 줄 오른쪽 예약 등록 옆으로
    set(box, html`${head(label, '', html`<div class="bk__view" role="group" aria-label="보기">${[['cal', '달력'], ['list', '목록'], ['set', '운영 시간']].map(([k, l]) => html`<button type="button" data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`)}</div><button class="btn" type="button" id="nw">예약 등록</button>`)}${tab === 'list' ? listV() : tab === 'cal' ? calV() : setV()}`);
    $('#nw', box).onclick = () => newLead('visit', reload);
    const s = $('#bs', box); if (s) s.onclick = () => {
      if (B.from >= B.to) return toast('종료 시간이 시작보다 늦어야 합니다', 'bad'); if (!B.days.length) return toast('운영 요일을 선택해 주세요', 'bad');
      const bad = B.closed.filter(d => !/^\d{4}-\d{2}-\d{2}$/.test(d)); if (bad.length) return toast(`휴무일 형식을 확인해 주세요: ${bad[0]}`, 'bad');
      const x = { ...B }; delete x.updatedAt; act(() => S.saveBooking(x), '저장했습니다');
    };
  };
  // 날짜를 누르면 화면이 다시 그려져 포커스가 빠지므로 Esc는 문서에서 받는다(창이 열려 있으면 창이 먼저)
  const esc = e => { if (!box.isConnected) return document.removeEventListener('keydown', esc); if (e.key === 'Escape' && sel && tab === 'cal' && !document.querySelector('dialog[open]')) { sel = null; draw(); } };
  document.addEventListener('keydown', esc);
  box.addEventListener('keydown', e => { const dy = e.target.closest?.('[data-day]'); if (dy && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); dy.click(); } });
  box.addEventListener('input', e => { const d = e.target.dataset; if (d.b) B[d.b] = e.target.type === 'checkbox' ? e.target.checked : d.b === 'closed' ? e.target.value.split(/[,\s]+/).filter(Boolean) : ['step', 'lead', 'horizon'].includes(d.b) ? +e.target.value : e.target.value; if (d.day) B.days = DAYS.map((_, i) => i).filter(i => i === +d.day ? e.target.checked : B.days.includes(i)); });
  box.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; return draw(); } const x = e.target.closest('[data-f]'); if (x) { f = x.dataset.f; return draw(); }
    const m = e.target.closest('[data-m]'); if (m) { const [y, mo] = ym.split('-').map(Number), d = new Date(Date.UTC(y, mo - 1 + +m.dataset.m, 1)); ym = d.toISOString().slice(0, 7); return draw(); }
    if (e.target.closest('[data-today]')) { ym = t0.slice(0, 7); return draw(); }
    if (e.target.closest('[data-close]')) { sel = null; return draw(); }
    const a = e.target.closest('[data-a]');
    const dy = !a && e.target.closest('[data-day]'); if (dy) { if (e.target.closest('a')) return; const d = dy.dataset.day; sel = sel === d ? null : d; ym = d.slice(0, 7); return draw(); }
    if (!a) return; const l = L.find(z => z.id === e.target.closest('[data-id]').dataset.id);
    ({ ok: () => decide(l), cancel: () => cancel(l), done: () => done(l, 'done'), follow: () => done(l, 'follow'), open: () => openLead(l, reload) })[a.dataset.a]();
  });
  draw();
  // HOME의 '상담 예약'에서 온 경우: 예약 등록 창을 연다
  if (q?.get('new')) { history.replaceState(null, '', '#/booking'); newLead('visit', reload); }
}
