// 상담: 대표 상담 채팅(대표 계정만 읽고 답한다), 문의·예약 처리
import { html, set, $, $$, telHref, man, num, toast } from '../../js/core/util.js';
import { fullName, LEAD_TYPES, LEAD_STATUS } from '../../js/core/model.js';
import * as chat from '../../js/core/chat.js';
import * as api from '../../admin/js/api.js';
import { listLeads, updateLead } from '../../admin/js/data.js';
import { hydrate } from '../../admin/js/ui.js';
import { bar, ic, ago, empty, sheet, ask, busy } from './ui.js';
import { visitDay } from './today.js';
import { bookingTimes } from '../../js/core/suite-api.js';
import { state as app, markLeadRead } from './app.js';
// 010-1234-5678 형태로 보여 준다(저장값은 그대로)
const telFmt = p => { const d = String(p || '').replace(/\D/g, ''); return /^01\d{8,9}$/.test(d) ? d.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3') : p; };

export default async function (box, ctx) {
  const [, kind, id] = ctx.parts;
  if (kind === 'c' && id) return room(box, ctx, id);
  if (kind === 'l' && id) return lead(box, ctx, id);
  // 매입관리(내 차 판매 접수)
  if (kind === 'b' && id) { markLeadRead(id); return (await import('./buy.js')).detail(box, ctx, id); }
  if (kind === 'buy') return (await import('./buy.js')).list(box, { ...ctx, seg: seg('buy', ctx.me.owner) });
  if (kind === 'leads' || !ctx.me.owner) return leads(box, ctx);
  if (!kind && !app.unread && app.newLeads) return app.newLeads === app.newBuy ? (await import('./buy.js')).list(box, { ...ctx, seg: seg('buy', ctx.me.owner), parts: ['talk', 'buy', 'new'] }) : leads(box, { ...ctx, parts: ['talk', 'leads', 'new'] });
  return rooms(box, ctx);
}
// 탭 이름 옆 숫자 = 답을 기다리는 채팅 / 새 문의·예약(하단 배지와 같은 수)
const segN = (n, k) => html`<i class="seg__n" data-n="${k}" ${n ? '' : 'hidden'}>${n > 9 ? '9+' : n || ''}</i>`;
const seg = (on, owner) => html`<div class="seg" role="tablist">${owner ? html`<a href="#/talk/c" role="tab" aria-selected="${on === 'chat'}">채팅${segN(app.unread, 'chat')}</a>` : ''}<a href="#/talk/leads/new" role="tab" aria-selected="${on === 'leads'}">문의·예약${segN((app.newLeads || 0) - (app.newBuy || 0), 'leads')}</a><a href="#/talk/buy" role="tab" aria-selected="${on === 'buy'}">매입${segN(app.newBuy, 'buy')}</a></div>`;

/* ---------- 채팅 목록 ---------- */
// 지금 상담 가능 스위치(고객 상담문의 화면에 표시). chat.js 에 기능이 있을 때만 보인다
const CB = '[전화 예약]';
const isCallback = c => String(c.lastText || '').startsWith(CB);
function liveBox(live) {
  if (!chat.setLive) return '';
  const on = chat.liveOn(live), until = on && live?.until ? new Date(live.until.toMillis ? live.until.toMillis() : live.until.seconds ? live.until.seconds * 1000 : live.until) : null;
  return html`<label class="live ${on ? 'is-on' : ''}"><span class="live__dot" aria-hidden="true"></span><span class="live__m"><b>${on ? '지금 상담 가능' : '부재중'}</b><small>${on ? `고객 화면에 ‘지금 상담 가능’ 표시 중 · ${until ? until.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }) : ''} 자동 꺼짐` : '켜면 고객 화면에 바로 상담 가능으로 보입니다'}</small></span><span class="sw"><input type="checkbox" id="live" ${on ? 'checked' : ''} aria-label="지금 상담 가능"></span></label>`;
}

async function rooms(box, { me }) {
  let st = { f: 'open' }, L = [], live = null;
  const draw = () => {
    // 답을 기다리는 상담을 맨 위에
    const show = L.filter(c => st.f === 'all' || (st.f === 'open' ? c.status !== 'closed' : c.status === 'closed')).sort((a, b) => (b.ownerNew && b.status !== 'closed') - (a.ownerNew && a.status !== 'closed'));
    const waiting = L.filter(c => c.ownerNew && c.status !== 'closed').length;
    set(box, html`${bar('상담문의')}<section class="pad">${seg('chat', me.owner)}
      <div id="livebox">${liveBox(live)}</div>
      ${waiting ? html`<p class="alert">답을 기다리는 고객 <b>${waiting}명</b> · 빠른 답장이 계약으로 이어집니다</p>` : ''}
      <div class="filters">${[['open', '진행 중'], ['closed', '종료'], ['all', '전체']].map(([k, t]) => html`<button type="button" data-f="${k}" aria-pressed="${st.f === k}">${t}</button>`)}</div>
      ${show.length ? html`<ul class="list">${show.map(c => html`<li><a class="row" href="#/talk/c/${c.id}"><span class="av">${(c.name || '고')[0]}</span><span class="row__m"><b>${c.name || '고객'} ${isCallback(c) ? html`<span class="tag tag--amber">전화 예약</span>` : html`<small class="muted">${chat.TOPICS[c.topic] || ''}</small>`}</b><small>${c.lastFrom === 'o' ? '나: ' : ''}${c.lastText || ''}</small>${c.vehicleName ? html`<small class="muted">${c.vehicleName}</small>` : ''}</span><span class="row__r"><small class="${c.ownerNew && c.status !== 'closed' ? 'wait' : 'muted'}">${c.ownerNew && c.status !== 'closed' ? (ago(c.lastAt) === '방금' ? '방금 도착' : `${ago(c.lastAt).replace(' 전', '')}째 대기`) : ago(c.lastAt)}</small>${c.ownerNew && c.status !== 'closed' ? html`<i class="dot dot--on">N</i>` : ''}</span></a></li>`)}</ul>`
        : empty(st.f === 'open' ? '진행 중인 채팅이 없습니다' : '채팅이 없습니다', '고객이 홈페이지에서 ‘대표와 상담하기’를 누르면 여기로 옵니다.')}
    </section>`);
  };
  box.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { st.f = b.dataset.f; draw(); } });
  box.addEventListener('change', async e => {
    if (e.target.id !== 'live') return; const on = e.target.checked; e.target.disabled = true;
    try { await chat.setLive(on); toast(on ? '지금 상담 가능으로 바꿨습니다' : '부재중으로 바꿨습니다'); } catch (err) { e.target.checked = !on; toast(api.errText(err), 'bad'); } finally { e.target.disabled = false; }
  });
  const stopLive = chat.watchLive ? await chat.watchLive(x => { live = x; const b = $('#livebox', box); if (b) set(b, liveBox(live)); }, 'owner').catch(() => null) : null;
  const stop = await chat.watchAll((list, err) => { if (err) { set(box, html`${bar('상담문의')}<section class="pad">${seg('chat', true)}${empty('채팅을 불러오지 못했습니다', api.errText(err))}</section>`); return; } L = list; draw(); });
  return () => { stop?.(); stopLive?.(); };
}

/* ---------- 채팅방 ---------- */
// 고객이 가장 많이 묻는 배터리·주행거리를 차량 정보에서 바로 넣는다(미입력은 '미확인')
function carFacts(v) {
  const e = v.ev || {}, soh = e.soh != null ? `${e.soh}%` : '미확인', rng = e.range != null ? `${num(e.range)}km` : '미확인';
  return `${fullName(v)} 안내드립니다.\n· 배터리 건강도(SOH): ${soh}${e.sohDate ? ` (${e.sohDate} 측정)` : ''}\n· 완충 주행가능거리: ${rng}\n· 주행거리: ${v.km != null ? num(v.km) + 'km' : '미확인'}\n· 판매 가격: ${man(v.price)}`;
}
const QUICK = ['문의 감사합니다. 확인 후 바로 안내드릴게요.', '방문 가능한 날짜와 시간을 알려 주세요.', '전화로 자세히 설명드려도 될까요?', '배터리 진단 자료를 보내드릴게요.'];

async function room(box, { me, alive }, cid) {
  if (!me.owner) { set(box, html`${bar('채팅', { back: '#/talk/leads' })}<section class="pad">${empty('대표 계정만 볼 수 있습니다', '상담 채팅은 대표 계정만 읽고 답할 수 있습니다.')}</section>`); return; }
  let C = null, M = [], car = null, first = true;
  set(box, html`${bar('채팅', { back: '#/talk', right: html`<button class="bar__btn" type="button" id="menu" aria-label="메뉴">${ic('more')}</button>` })}
    <div class="chathead" id="ch"></div><ol class="msgs" id="msgs" aria-live="polite"></ol>
    <form class="composer" id="cf"><div class="qr" id="qr"></div><div class="composer__in"><textarea name="t" rows="1" placeholder="답장 입력" aria-label="답장" maxlength="2000"></textarea><button class="btn btn--main btn--icon" type="submit" aria-label="보내기">${ic('send')}</button></div></form>`);
  const ta = $('textarea', box), head = () => {
    if (!C) return;
    const tel = telHref(C.phone), sms = chat.smsHref(C.phone);
    set($('#ch', box), html`<div class="row"><span class="av">${(C.name || '고')[0]}</span><span class="row__m"><b>${C.name || '고객'}</b><small class="muted">${chat.TOPICS[C.topic] || ''}${C.status === 'closed' ? ' · 종료됨' : ''}</small></span>
      ${tel ? html`<a class="btn btn--icon" href="${tel}" aria-label="전화">${ic('call')}</a>` : ''}${sms ? html`<a class="btn btn--icon" href="${sms}" aria-label="문자">${ic('sms')}</a>` : ''}</div>
      ${C.vehicleId ? html`<a class="carlink" href="#/car/${C.vehicleId}">${ic('cars')} ${C.vehicleName || '문의 차량'}</a>` : ''}`);
  };
  const quick = () => set($('#qr', box), html`${car ? html`<button type="button" data-q="car" class="is-key">차량 배터리·주행거리 넣기</button>` : ''}${QUICK.map((q, i) => html`<button type="button" data-q="${i}">${q}</button>`)}`);
  const draw = () => {
    const ol = $('#msgs', box), near = innerHeight + scrollY > document.body.scrollHeight - 120;
    set(ol, html`${M.map(m => html`<li class="msg msg--${m.from === 'o' ? 'me' : 'them'} ${m.from !== 'o' && String(m.text).startsWith(CB) ? 'msg--cb' : ''}"><p>${m.text}</p><small>${chat.clock(m.at)}</small></li>`)}`);
    if (first || near) { scrollTo(0, document.body.scrollHeight); first = false; }
  };
  const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'; };
  ta.addEventListener('input', fit);
  $('#qr', box).onclick = e => { const b = e.target.closest('[data-q]'); if (!b) return; const q = b.dataset.q; ta.value = q === 'car' ? carFacts(car) : (ta.value ? ta.value + ' ' : '') + QUICK[q]; fit(); ta.focus(); };
  $('#cf', box).onsubmit = async e => {
    e.preventDefault(); const t = ta.value.trim(); if (!t) return;
    const b = $('[type=submit]', box); b.disabled = true;
    try { await chat.send('owner', cid, t); ta.value = ''; fit(); } catch (err) { toast(api.errText(err), 'bad'); } finally { b.disabled = false; }
  };
  $('#menu', box).onclick = () => {
    if (!C) return;
    const closed = C.status === 'closed', s = sheet(html`<h2>${C.name || '고객'}</h2><div class="sheet__list">
      <button class="btn btn--block" type="button" data-s>${closed ? '상담 다시 열기' : '상담 종료로 표시'}</button>
      <button class="btn btn--block btn--bad" type="button" data-del>대화 삭제</button></div>`);
    $('[data-s]', s).onclick = async () => { s.close(); try { await chat.setStatus(cid, closed ? 'open' : 'closed'); toast(closed ? '다시 열었습니다' : '종료로 표시했습니다'); } catch (err) { toast(api.errText(err), 'bad'); } };
    $('[data-del]', s).onclick = async () => { s.close(); if (!await ask('대화 삭제', '이 고객과의 대화를 모두 지웁니다. 되돌릴 수 없습니다.', '삭제', true)) return; try { await chat.remove(cid); location.hash = '#/talk'; } catch (err) { toast(api.errText(err), 'bad'); } };
  };
  const s1 = await chat.watchConsult('owner', cid, c => {
    if (!alive()) return; C = c; if (!c) { set(box, html`${bar('채팅', { back: '#/talk' })}<section class="pad">${empty('삭제된 대화입니다')}</section>`); return; }
    head(); if (c.ownerNew) chat.seen('owner', cid).catch(() => {});
    if (c.vehicleId && !car) api.loadVehicle(c.vehicleId).then(r => { car = r?.vehicle || null; if (alive()) quick(); }).catch(() => {});
  });
  const s2 = await chat.watchMessages('owner', cid, (list, err) => { if (!alive()) return; if (err) return toast(api.errText(err), 'bad'); M = list; draw(); });
  quick();
  return () => { s1?.(); s2?.(); };
}

/* ---------- 문의·예약 목록 ---------- */
async function leads(box, { me, parts = [] }) {
  const L = (await listLeads()).filter(l => l.type !== 'sell'), st = { f: ['new', 'visit', 'all'].includes(parts[2]) ? parts[2] : 'open' };
  const OPEN = l => !['done', 'lost'].includes(l.status);
  const draw = () => {
    const show = L.filter(l => st.f === 'all' || (st.f === 'new' ? l.status === 'new' : st.f === 'visit' ? l.type === 'visit' && OPEN(l) : OPEN(l)));
    set(box, html`${bar('상담문의')}<section class="pad">${seg('leads', me.owner)}
      <div class="filters">${[['open', '진행 중'], ['new', '신규'], ['visit', '방문 예약'], ['all', '전체']].map(([k, t]) => html`<button type="button" data-f="${k}" aria-pressed="${st.f === k}">${t} <small>${L.filter(l => k === 'all' || (k === 'new' ? l.status === 'new' : k === 'visit' ? l.type === 'visit' && OPEN(l) : OPEN(l))).length}</small></button>`)}</div>
      ${show.length ? html`<ul class="list">${show.map(l => html`<li><a class="row" href="#/talk/l/${l.id}"><span class="tag tag--${l.status === 'new' ? 'red' : l.type === 'visit' ? 'blue' : 'gray'}">${LEAD_TYPES[l.type] || '문의'}</span><span class="row__m"><b>${l.name || '이름 없음'} <small class="muted">${LEAD_STATUS[l.type]?.[l.status] || l.status}</small></b><small>${visitDay(l) ? `${visitDay(l)} ${l.detail?.visitTime || ''} · ` : ''}${l.vehicleName || l.detail?.topic || l.message || ''}</small></span><small class="muted">${ago(l.createdAt)}</small></a></li>`)}</ul>` : empty('해당하는 문의가 없습니다')}
    </section>`);
  };
  box.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { st.f = b.dataset.f; draw(); } });
  draw();
}

/* ---------- 문의 상세 ---------- */
// 고객이 차량 상세 ASK PARTNERS에서 물어본 것(summary 안 'ASK 질문: …')과 그 외 신청 내용을 나눈다
const splitAsk = t => { const s = String(t || ''), i = s.indexOf('ASK 질문: '); return i < 0 ? { rest: s, asks: [] } : { rest: s.slice(0, i).replace(/\s*·\s*$/, ''), asks: s.slice(i + 8).split(' / ').map(x => x.trim()).filter(Boolean) }; };
const tried = new Map();
// AI 통화 포인트: 물어본 질문이 있는 문의를 처음 열 때 한 번 만든다(관리자 AI 예산, 이름·연락처는 보내지 않음)
async function makeNote(l) {
  const d = l.detail || {}, r = await (await import('../../admin/js/ai-service.js')).call('run', { task: 'leadnote', data: { id: l.vehicleId || '', type: l.type, purpose: d.purpose || '', summary: d.summary || '', message: l.message || '' } });
  if (!r?.text?.need) throw new Error('AI가 정리하지 못했습니다');
  const aiNote = { need: r.text.need, first: r.text.first || [], at: Date.now() }; await updateLead(l.id, { aiNote }); return aiNote;
}
function visitCard(l, slots) {
  const d = l.detail || {}, on = l.status === 'confirm' && d.slotDate, day = d.slotDate || d.visitDate || '', t = d.slotTime || d.visitTime || '';
  const list = slots.includes(t) || !/^\d\d:\d\d$/.test(t) ? slots : [...slots, t].sort();
  return html`<div class="card form vb" id="vb"><h2 class="h">방문 일정 ${on ? html`<small class="tag tag--blue">확정</small>` : html`<small class="tag tag--red">확정 대기</small>`}</h2>
    <p class="muted">고객 요청: ${[d.visitDate, d.visitTime, d.kind].filter(Boolean).join(' · ') || '없음'}</p>
    <div class="grid2"><label class="f"><span>날짜</span><input type="date" name="d" value="${day}"></label><label class="f"><span>시간</span><select name="t"><option value="">선택</option>${list.map(x => html`<option value="${x}" ${x === t ? 'selected' : ''}>${x}</option>`)}</select></label></div>
    <div class="acts"><button class="btn" type="button" data-vb="cancel">${on ? '예약 취소' : '요청 취소'}</button><button class="btn btn--main" type="button" data-vb="ok">${on ? '이 시간으로 변경' : '이 시간으로 확정'}</button></div></div>`;
}
async function lead(box, { alive }, id) {
  const load = async () => (await listLeads()).find(x => x.id === id);
  let l = await load(); if (!alive()) return;
  markLeadRead(id);
  if (l?.type === 'sell') { location.replace(`#/talk/b/${id}`); return; }
  // 방문 예약: 대표가 요청 시간을 확인하고 확정·변경·취소한다(확정 시각은 고객 화면에서 닫힌다)
  const S = l?.type === 'visit' ? await import('../../admin/js/suite.js') : null, B = S ? await S.getBooking().catch(() => null) : null;
  const slots = B ? bookingTimes(B) : [];
  const draw = () => {
    if (!l) return set(box, html`${bar('문의', { back: '#/talk/leads' })}<section class="pad">${empty('삭제된 문의입니다')}</section>`);
    const d = l.detail || {}, tel = telHref(l.phone), sms = chat.smsHref(l.phone);
    const vis = !!S, info = [[l.type === 'sell' ? '차량' : '희망 모델', [d.model, d.trim].filter(Boolean).join(' ')], ['연식', d.year], ['예산', d.budget], ['방문', !vis && visitDay(l) && `${visitDay(l)} ${d.visitTime || ''}`], ['문의 내용', d.topic || l.message], ['주행거리', d.km && (/^\d+$/.test(d.km) ? `${num(d.km)}km` : d.km)], ['구분', l.type === 'sell' && d.kind], ['옵션', d.options], ['사고', d.accident], ['희망가', d.price && `${num(d.price)}만원`], ['조건', d.purpose], ['신청 내용', splitAsk(d.summary).rest]].filter(x => x[1]);
    const asks = splitAsk(d.summary).asks, canNote = asks.length > 0 || /^\[질문\]/.test(l.message || ''), N = l.aiNote;
    const pics = +(d.photos || 0);
    set(box, html`${bar(LEAD_TYPES[l.type] || '문의', { back: '#/talk/leads' })}<section class="pad">
      <div class="card lhd"><div class="row"><span class="av">${(l.name || '고')[0]}</span><span class="row__m"><b>${l.name || '이름 없음'}</b><small class="muted">${telFmt(l.phone) || '연락처 없음'} · ${ago(l.createdAt)} 접수</small></span>
          ${tel ? html`<a class="rbtn rbtn--main" href="${tel}" aria-label="전화">${ic('call')}</a>` : ''}${sms ? html`<a class="rbtn" href="${sms}" aria-label="문자">${ic('sms')}</a>` : ''}</div>
        ${l.vehicleId ? html`<a class="carlink" href="#/car/${l.vehicleId}">${ic('cars')} ${l.vehicleName || '문의 차량'}</a>` : ''}
        ${info.length ? html`<dl class="dl">${info.map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>` : ''}${pics ? html`<div class="lpics">${Array.from({ length: pics }, (_, i) => html`<img data-path="leads/${l.id}/${i}.jpg" alt="고객 차량 사진 ${i + 1}" loading="lazy">`)}</div>` : ''}</div>
      ${canNote ? html`<div class="card aino"><h2 class="h">AI 통화 포인트</h2>${N ? html`<p><b>${N.need}</b></p>${N.first?.length ? html`<ul>${N.first.map(x => html`<li>${x}</li>`)}</ul>` : ''}<small class="muted">AI 정리예요. 숫자는 차량 정보로 한 번 더 확인하세요.</small>` : html`<p class="muted" id="ainost">${tried.get(id) || '정리하는 중…'}</p>${tried.get(id) ? html`<button class="btn" type="button" id="ainogo">다시 만들기</button>` : ''}`}
        ${asks.length ? html`<h3 class="aino__h">고객이 물어본 것</h3><ul class="aino__q">${asks.map(x => html`<li>${x}</li>`)}</ul>` : ''}</div>` : ''}
      ${S && ['new', 'confirm', 'follow'].includes(l.status) ? visitCard(l, slots) : ''}
      <details class="card fold" ${vis ? '' : 'open'}><summary>진행 상태 · 메모${l.log?.length ? html` <small class="muted">기록 ${l.log.length}</small>` : ''}</summary><form class="form" id="lf">
        <label class="f"><span>진행 상태</span><select name="status">${Object.entries(LEAD_STATUS[l.type] || LEAD_STATUS.buy).map(([k, t]) => html`<option value="${k}" ${k === l.status ? 'selected' : ''}>${t}</option>`)}</select></label>
        <label class="f"><span>다음 연락일</span><input type="date" name="nextAt" value="${l.nextAt || ''}"></label>
        <label class="f"><span>상담 메모 추가</span><textarea name="note" rows="2" placeholder="예: 통화함. 주말 시승 희망"></textarea></label>
        <button class="btn btn--main btn--block" type="submit">저장</button></form>
      ${l.log?.length ? html`<h2 class="h">상담 기록</h2><ol class="log">${[...l.log].reverse().map(x => html`<li><small class="muted">${new Date(x.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · ${x.by}</small><p>${x.text}</p></li>`)}</ol>` : ''}</details>
    </section>`);
    hydrate(box);
    const gen = async () => { tried.set(id, ''); try { l.aiNote = await makeNote(l); } catch (err) { tried.set(id, err?.message || '정리하지 못했어요.'); } if (alive()) draw(); };
    if (canNote && !N && !tried.has(id)) gen();
    $('#ainogo', box)?.addEventListener('click', () => { tried.delete(id); draw(); });
    $('#vb', box)?.addEventListener('click', e => {
      const b = e.target.closest('[data-vb]'); if (!b) return;
      const f = $('#vb', box), d = f.querySelector('[name=d]').value, t = f.querySelector('[name=t]').value, cancel = b.dataset.vb === 'cancel';
      if (!cancel && (!d || !t)) return toast('날짜와 시간을 골라 주세요', 'bad');
      busy(b, cancel ? '취소 중…' : '확정 중…', async () => {
        try {
          await S.bookLead(l, cancel ? null : { d, t }, { status: cancel ? 'lost' : 'confirm' }, cancel ? '예약 취소' : `예약 확정: ${d} ${t}`);
          toast(cancel ? '예약을 취소했습니다. 그 시간이 다시 열립니다' : '예약을 확정했습니다'); l = await load(); if (alive()) draw();
        } catch (err) { toast(err instanceof S.SlotTaken ? err.message : api.errText(err), 'bad'); }
      });
    });
    $('#lf', box).onsubmit = e => {
      e.preventDefault(); const f = e.target, note = f.note.value.trim(), patch = { status: f.status.value, nextAt: f.nextAt.value || '' };
      busy($('[type=submit]', f), '저장 중…', async () => {
        try { const msg = note || (patch.status !== l.status ? `상태: ${LEAD_STATUS[l.type]?.[patch.status] || patch.status}` : ''); if (S && patch.status === 'lost' && l.status !== 'lost') await S.bookLead(l, null, patch, msg || '예약 취소'); else await updateLead(id, patch, msg); toast('저장했습니다'); l = await load(); if (alive()) draw(); }
        catch (err) { toast(api.errText(err), 'bad'); }
      });
    };
  };
  draw();
}
