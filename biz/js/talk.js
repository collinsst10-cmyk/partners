// 상담: 대표 상담 채팅(대표 계정만 읽고 답한다), 문의·예약 처리
import { html, set, $, $$, telHref, man, num, toast, toMs } from '../../js/core/util.js';
import { fullName, LEAD_TYPES, LEAD_STATUS } from '../../js/core/model.js';
import * as chat from '../../js/core/chat.js';
import * as api from '../../admin/js/api.js';
import { listLeads, updateLead } from '../../admin/js/data.js';
import { hydrate } from '../../admin/js/ui.js';
import { bar, ic, ago, empty, sheet, ask, busy } from './ui.js';
import { visitDay } from './today.js';
import { consultKind, koreaDay } from './home-data.js';
import { bookingTimes } from '../../js/core/suite-api.js';
import { state as app, markLeadRead } from './app.js';
import * as MT from './match.js';
// 010-1234-5678 형태로 보여 준다(저장값은 그대로)
// 같은 번호의 문의·매입 접수·채팅을 한 고객으로 묶는다(번호 숫자만 비교)
const digits = p => String(p || '').replace(/\D/g, '');
const samePhone = (all, l) => { const k = digits(l.phone); return k.length >= 9 ? all.filter(x => x.id !== l.id && digits(x.phone) === k) : []; };
// 차량 상세 '바로구매'로 온 문의는 구매 상담과 구분해 '구매 신청'으로 보인다(저장 type은 buy, detail.kind '구매 의사')
const kindOf = l => l.type === 'buy' && l.detail?.kind === '구매 의사' ? '구매 신청' : LEAD_TYPES[l.type] || '문의';
const telFmt = p => { const d = String(p || '').replace(/\D/g, ''); return /^01\d{8,9}$/.test(d) ? d.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3') : p; };

export default async function (box, ctx) {
  const [, kind, id] = ctx.parts;
  if (kind === 'c' && id) return room(box, ctx, id);
  if (kind === 'l' && id) return lead(box, ctx, id);
  // 매입관리(내 차 판매 접수)
  if (kind === 'b' && id) { markLeadRead(id); return (await import('./buy.js')).detail(box, ctx, id); }
  if (kind === 'buy') return (await import('./buy.js')).list(box, { ...ctx, seg: seg('buy', ctx.me.owner) });
  if (kind === 'c' && !ctx.me.owner) { set(box, html`${bar('상담문의')}<section class="pad">${seg('chat', false)}${empty('채팅은 대표 계정에서만 보여요', '지금 로그인한 계정은 대표 계정이 아니라서 고객 채팅과 채팅 알림이 오지 않아요. 대표 계정으로 로그인하면 바로 보여요.')}</section>`); return; }
  if (kind === 'leads' || !ctx.me.owner) return leads(box, ctx);
  if (!kind && !app.unread && app.newLeads) return app.newLeads === app.newBuy ? (await import('./buy.js')).list(box, { ...ctx, seg: seg('buy', ctx.me.owner), parts: ['talk', 'buy', 'new'] }) : leads(box, { ...ctx, parts: ['talk', 'leads', 'new'] });
  return rooms(box, ctx);
}
// 탭 이름 옆 숫자 = 답을 기다리는 채팅 / 새 문의·예약(하단 배지와 같은 수)
const segN = (n, k) => html`<i class="seg__n" data-n="${k}" ${n ? '' : 'hidden'}>${n > 9 ? '9+' : n || ''}</i>`;
// 채팅 칸은 모든 계정에 보인다(v4.79.2). 대표가 아닌 계정은 눌렀을 때 '대표 계정만' 안내(고객 채팅이 안 오는 것으로 오해하지 않게)
export const seg = (on, owner) => html`<div class="seg" role="tablist"><a href="#/talk/c" role="tab" aria-selected="${on === 'chat'}">채팅${owner ? segN(app.unread, 'chat') : ''}</a><a href="#/talk/leads/new" role="tab" aria-selected="${on === 'leads'}">문의·예약${segN((app.newLeads || 0) - (app.newBuy || 0), 'leads')}</a><a href="#/talk/buy" role="tab" aria-selected="${on === 'buy'}">매입${segN(app.newBuy, 'buy')}</a><a href="#/members" role="tab" aria-selected="${on === 'members'}">회원</a></div>`;

/* ---------- 채팅 목록 ---------- */
// 지금 상담 가능 스위치(고객 상담문의 화면에 표시). chat.js 에 기능이 있을 때만 보인다
const CB = '[전화 예약]';
const isCallback = c => String(c.lastText || '').startsWith(CB);
function liveBox(live) {
  if (!chat.setLive) return '';
  const on = chat.liveOn(live), until = on && live?.until ? new Date(live.until.toMillis ? live.until.toMillis() : live.until.seconds ? live.until.seconds * 1000 : live.until) : null;
  return html`<label class="live ${on ? 'is-on' : ''}"><span class="live__dot" aria-hidden="true"></span><span class="live__m"><b>${on ? '지금 상담 가능' : '부재중'}</b><small>${on ? `고객 화면에 ‘지금 상담 가능’ 표시 중 · ${until ? until.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }) : ''} 자동 꺼짐` : '켜면 고객 화면에 바로 상담 가능으로 보입니다'}</small></span><span class="sw"><input type="checkbox" id="live" ${on ? 'checked' : ''} aria-label="지금 상담 가능"></span></label>`;
}

// 새 문의가 와서 화면을 다시 그려도 고른 필터를 지킨다(채팅은 모듈 변수, 문의·매입은 주소에)
let chatF = 'open';
const keepF = h => { if (location.hash !== h) history.replaceState(null, '', h); };
async function rooms(box, { me, alive }) {
  let st = { f: chatF }, L = [], live = null, MP = new Set(), MR = 0;
  // 회원(MEMBERS): 인증 회원 번호와 같은 상담은 '회원' 표시 + 맨 위, 새 회원 요청은 목록 위 한 줄
  import('./members.js').then(async m => { [MP, MR] = await Promise.all([m.memberPhones(), m.newRequests()]); if (L.length || MR) draw(); }).catch(() => {});
  const isMem = c => MP.has(String(c.phone || '').replace(/\D/g, ''));
  const draw = () => {
    // 답을 기다리는 상담 → 회원 상담 순으로 맨 위에
    const w = c => (c.ownerNew && c.status !== 'closed') * 2 + isMem(c);
    const show = L.filter(c => st.f === 'all' || (st.f === 'open' ? c.status !== 'closed' : c.status === 'closed')).sort((a, b) => w(b) - w(a));
    const waiting = L.filter(c => c.ownerNew && c.status !== 'closed').length;
    set(box, html`${bar('상담문의')}<section class="pad">${seg('chat', me.owner)}
      <div id="livebox">${liveBox(live)}</div>
      ${MR ? html`<a class="alert" href="#/members">회원 요청 <b>${MR}건</b> · MY TESLA 회원이 기다립니다</a>` : ''}
      ${waiting ? html`<p class="alert">답을 기다리는 고객 <b>${waiting}명</b> · 빠른 답장이 계약으로 이어집니다</p>` : ''}
      <div class="filters filters--grid">${[['open', '진행 중'], ['closed', '종료'], ['all', '전체']].map(([k, t]) => html`<button type="button" data-f="${k}" aria-pressed="${st.f === k}">${t}</button>`)}</div>
      ${show.length ? html`<ul class="list">${show.map(c => html`<li><a class="row" href="#/talk/c/${c.id}"><span class="av">${(c.name || '고')[0]}</span><span class="row__m"><b>${c.name || '고객'} ${isMem(c) ? html`<span class="tag tag--gold">회원</span>` : ''}${isCallback(c) ? html`<span class="tag tag--amber">전화 예약</span>` : html`<small class="muted">${chat.TOPICS[c.topic] || ''}</small>`}</b><small>${c.lastFrom === 'o' ? '나: ' : ''}${c.lastText || ''}</small>${c.vehicleName ? html`<small class="muted">${c.vehicleName}</small>` : ''}</span><span class="row__r"><small class="${c.ownerNew && c.status !== 'closed' ? 'wait' : 'muted'}">${c.ownerNew && c.status !== 'closed' ? (ago(c.lastAt) === '방금' ? '방금 도착' : `${ago(c.lastAt).replace(' 전', '')}째 대기`) : ago(c.lastAt)}</small>${c.ownerNew && c.status !== 'closed' ? html`<i class="dot dot--on">N</i>` : ''}</span></a></li>`)}</ul>`
        : empty(st.f === 'open' ? '진행 중인 채팅이 없습니다' : '채팅이 없습니다', '고객이 홈페이지에서 ‘대표와 상담하기’를 누르면 여기로 옵니다.')}
    </section>`);
  };
  if (alive()) keepF('#/talk/c');
  box.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { st.f = chatF = b.dataset.f; draw(); } });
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
// 빠른 답장: 짧은 이름(격자 버튼) + 넣을 문장
const QUICK = [['확인 후 안내', '문의 감사합니다. 확인 후 바로 안내드릴게요.'], ['방문 일정', '방문 가능한 날짜와 시간을 알려 주세요.'], ['전화 상담', '전화로 자세히 설명드려도 될까요?'], ['배터리 자료', '배터리 진단 자료를 보내드릴게요.']];
// 키보드가 열리면 입력창을 키보드 바로 위로 올리고 하단 메뉴는 숨긴다(iOS Safari·안드로이드 공통: visualViewport)
// 홈 화면 앱(iOS 26)은 키보드가 열릴 때 innerHeight도 함께 줄어 차이가 0이 된다 → 입력창 초점 + 처음 높이 대비로도 판단한다(고객 채팅과 같은 기준)
function keyboard(root, ta) {
  const vv = window.visualViewport; if (!vv) return () => {};
  let full = Math.max(innerHeight, vv.height); const touch = matchMedia('(pointer:coarse)').matches;
  const on = () => {
    const kb = Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)), foc = document.activeElement === ta;
    if (!foc) full = Math.max(full, vv.height);
    root.style.setProperty('--kb', kb + 'px'); root.classList.toggle('kb-open', kb > 80 || foc && touch && (full - vv.height > 120 || screen.height - vv.height > 260));
  };
  const late = () => setTimeout(on, 350), out = () => setTimeout(on, 50);
  vv.addEventListener('resize', on); vv.addEventListener('scroll', on); ta.addEventListener('focus', late); ta.addEventListener('blur', out); on();
  return () => { vv.removeEventListener('resize', on); vv.removeEventListener('scroll', on); root.classList.remove('kb-open'); root.style.removeProperty('--kb'); };
}

async function room(box, { me, alive }, cid) {
  if (!me.owner) { set(box, html`${bar('채팅', { back: '#/talk/leads' })}<section class="pad">${empty('대표 계정만 볼 수 있습니다', '상담 채팅은 대표 계정만 읽고 답할 수 있습니다.')}</section>`); return; }
  let C = null, M = [], car = null, first = true, aiOk = false, tag = '', tagAsk = false;
  import('../../admin/js/ai-service.js').then(async m => { aiOk = !!m.ready(await m.settings()); quick(); autoDraft(); }).catch(() => {});
  // 고객 이름·전화·문자를 상단 한 줄에 둔다(별도 고객 줄 없이)
  set(box, html`<header class="bar chatbar"><a class="bar__btn" href="#/talk" aria-label="뒤로">${ic('back')}</a><div class="chatbar__who" id="ch"><b>채팅</b></div><span class="chatbar__acts" id="cha"></span><button class="bar__btn" type="button" id="menu" aria-label="메뉴">${ic('more')}</button></header>
    <div class="chatcar" id="cc" hidden></div><ol class="msgs" id="msgs" aria-live="polite"></ol>
    <form class="composer" id="cf"><div class="qr" id="qr" hidden></div><div class="composer__in"><button class="composer__qr" type="button" id="qrt" aria-label="빠른 답장" aria-expanded="false" aria-controls="qr">${ic('bolt')}</button><textarea name="t" rows="1" placeholder="답장 입력" aria-label="답장" maxlength="2000"></textarea><button class="composer__send" type="submit" aria-label="보내기" disabled>${ic('send')}</button></div></form>`);
  const ta = $('textarea', box), cf = $('#cf', box), sendB = $('.composer__send', box), qr = $('#qr', box), qrt = $('#qrt', box), head = () => {
    if (!C || !alive()) return;
    // 회원 계정으로 들어온 고객이면 '회원'·'오너'(v4.46). 대화마다 한 번만 읽는다
    if (!tagAsk) { tagAsk = true; chat.memberOf(C.uid).then(x => { if (x) { tag = x; head(); } }).catch(() => {}); }
    const tel = telHref(C.phone), sms = chat.smsHref(C.phone);
    set($('#ch', box), html`<span class="av">${(C.name || '고')[0]}</span><span class="chatbar__m"><b>${C.name || '고객'}</b><small>${tag ? `${tag} · ` : ''}${chat.TOPICS[C.topic] || '상담'}${C.pushToken ? ' · 답장 알림 켬' : ''}${C.status === 'closed' ? ' · 종료됨' : ''}</small></span>`);
    set($('#cha', box), html`${tel ? html`<a class="bar__btn" href="${tel}" aria-label="전화">${ic('call')}</a>` : ''}${sms ? html`<a class="bar__btn" href="${sms}" aria-label="문자">${ic('sms')}</a>` : ''}`);
    const cc = $('#cc', box); cc.hidden = !C.vehicleId;
    if (C.vehicleId) set(cc, html`<a class="carlink" href="#/car/${C.vehicleId}">${ic('cars')}<span>${C.vehicleName || '문의 차량'}</span>${ic('chev')}</a>`);
  };
  // AI 답장 초안: 마지막 고객 메시지와 문의 차량 사실로 초안만 만든다(입력창에 넣기만, 보내기는 대표가)
  const lastC = () => [...M].reverse().find(m => m.from !== 'o' && !String(m.text).startsWith(CB));
  const quick = () => { if (!alive()) return; const half = aiOk && car ? 'is-half' : ''; set(qr, html`${aiOk ? html`<button type="button" data-q="ai" class="is-key ${half}">AI 답장 초안 <small>마지막 질문에 맞춰</small></button>` : ''}${car ? html`<button type="button" data-q="car" class="is-key ${half}">차량 정보 넣기 <small>배터리·주행거리·가격</small></button>` : ''}${QUICK.map(([t, q], i) => html`<button type="button" data-q="${i}" title="${q}">${t}</button>`)}`); };
  const openQr = v => { qr.hidden = !v; qrt.setAttribute('aria-expanded', v); pad(); if (v) scrollTo(0, document.body.scrollHeight); };
  // 메시지 목록 아래 여백 = 입력창 높이(빠른 답장을 열어도 마지막 메시지가 가려지지 않게)
  const pad = () => { box.style.setProperty('--cmp', cf.offsetHeight + 'px'); };
  const draw = () => {
    if (!alive() || !C) return;
    const ol = $('#msgs', box), near = innerHeight + scrollY > document.body.scrollHeight - 120;
    // 같은 사람이 같은 분에 연달아 보낸 메시지는 시간을 마지막에만 표시
    set(ol, html`${M.map((m, i) => { const me = m.from === 'o', t = chat.clock(m.at), nx = M[i + 1], last = !nx || (nx.from === 'o') !== me || chat.clock(nx.at) !== t;
      return html`<li class="msg msg--${me ? 'me' : 'them'} ${!me && String(m.text).startsWith(CB) ? 'msg--cb' : ''} ${last ? '' : 'msg--cont'}"><p>${m.text}</p>${last ? html`<small>${t}</small>` : ''}</li>`; })}`);
    if (first || near) { scrollTo(0, document.body.scrollHeight); first = false; }
  };
  // 쓰다 만 답장은 이 기기에 남겨 두었다가 다시 열면 이어서 쓴다(전화를 받거나 다른 고객을 보고 와도 그대로)
  const DK = 'biz.chatdraft.' + cid, draft = v => { try { v ? localStorage.setItem(DK, v) : localStorage.removeItem(DK); } catch { /* */ } };
  const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 132) + 'px'; sendB.disabled = !ta.value.trim(); pad(); draft(ta.value.trim() ? ta.value : ''); };
  ta.addEventListener('input', fit);
  try { ta.value = localStorage.getItem(DK) || ''; } catch { /* */ } fit();
  ta.addEventListener('focus', () => setTimeout(() => scrollTo(0, document.body.scrollHeight), 300));
  qrt.onclick = () => openQr(qr.hidden);
  // 비서처럼: 마지막 메시지가 고객이면 대화를 열 때 답장 초안을 입력창에 미리 써 둔다(같은 메시지는 한 번만, 보내기는 대표가)
  const autoDraft = () => {
    const last = M[M.length - 1]; if (!aiOk || !last || last.from === 'o' || ta.value.trim() || ta.disabled || C?.status === 'closed') return;
    const k = `${cid}:${last.id || toMs(last.at)}`; let seen = []; try { seen = JSON.parse(sessionStorage.getItem('biz.rd') || '[]'); } catch {}
    if (seen.includes(k)) return; try { sessionStorage.setItem('biz.rd', JSON.stringify([...seen.slice(-50), k])); } catch {}
    aiDraft(true);
  };
  const aiDraft = async auto => {
    if (!lastC()) return auto ? null : toast('답할 고객 메시지가 없습니다', 'bad');
    const keep = ta.value; ta.value = ''; ta.placeholder = 'AI가 답장을 쓰는 중…'; ta.disabled = true;
    try {
      const m = await import('../../admin/js/ai-service.js'), v = car;
      const t = await m.ask({ task: 'reply', data: { msgs: M.slice(-8).map(x => ({ from: x.from === 'o' ? 'o' : 'c', text: m.scrub(x.text) })), ...(v ? { car: { name: fullName(v), price: man(v.price), facts: carFacts(v).split('\n').slice(1).map(l => l.replace(/^· /, '')).filter(l => !l.includes('미확인')) } } : {}) } });
      ta.value = t.replace(/!/g, '.').replace(/추천/g, '안내').trim().slice(0, 200) || keep;
    } catch (err) { ta.value = keep; if (!auto) toast(err.message || 'AI 답장을 만들지 못했습니다', 'bad'); }
    finally { ta.disabled = false; ta.placeholder = '답장 입력'; fit(); if (!auto) ta.focus(); }
  };
  qr.onclick = e => { const b = e.target.closest('[data-q]'); if (!b) return; const q = b.dataset.q; if (q === 'ai') { openQr(false); return aiDraft(); } ta.value = q === 'car' ? carFacts(car) : (ta.value ? ta.value + ' ' : '') + QUICK[q][1]; openQr(false); fit(); ta.focus(); };
  cf.onsubmit = async e => {
    e.preventDefault(); const t = ta.value.trim(); if (!t) return;
    ta.value = ''; fit(); // 보내는 동안 이어서 쓴 글이 지워지지 않게 먼저 비우고, 실패하면 되돌린다
    try { await chat.send('owner', cid, t); } catch (err) { ta.value = ta.value ? `${t}\n${ta.value}` : t; fit(); toast(api.errText(err), 'bad'); }
  };
  // 보내기를 눌러도 키보드가 내려가지 않고, 대화 영역을 누르면 내려간다(카톡처럼)
  sendB.addEventListener('pointerdown', e => e.preventDefault());
  $('#msgs', box).addEventListener('click', e => { if (!e.target.closest('a,button') && !getSelection()?.toString()) ta.blur(); });
  $('#menu', box).onclick = () => {
    if (!C) return;
    const closed = C.status === 'closed', s = sheet(html`<h2>${C.name || '고객'}</h2><div class="sheet__list">
      <button class="btn btn--block" type="button" data-s>${closed ? '상담 다시 열기' : '상담 종료로 표시'}</button>
      <button class="btn btn--block btn--bad" type="button" data-del>대화 삭제</button></div>`);
    $('[data-s]', s).onclick = async () => { s.close(); try { await chat.setStatus(cid, closed ? 'open' : 'closed'); toast(closed ? '다시 열었습니다' : '종료로 표시했습니다'); } catch (err) { toast(api.errText(err), 'bad'); } };
    $('[data-del]', s).onclick = async () => { s.close(); if (!await ask('대화 삭제', '이 고객과의 대화를 모두 지웁니다. 되돌릴 수 없습니다.', '삭제', true)) return; try { await chat.remove(cid); location.hash = '#/talk'; } catch (err) { toast(api.errText(err), 'bad'); } };
  };
  const s1 = await chat.watchConsult('owner', cid, c => {
    if (!alive()) return; C = c; cf.hidden = !c;
    // 지워진 대화: 화면 틀은 두고 안내만(예시 모드처럼 대화가 뒤늦게 생기면 그대로 이어서 보인다)
    if (!c) { set($('#msgs', box), html`<li>${empty('삭제된 대화입니다')}</li>`); return; }
    head(); draw(); if (c.ownerNew) chat.seen('owner', cid).catch(() => {});
    if (c.vehicleId && !car) api.loadVehicle(c.vehicleId).then(r => { car = r?.vehicle || null; quick(); }).catch(() => {});
  });
  const s2 = await chat.watchMessages('owner', cid, (list, err) => { if (!alive()) return; if (err) return toast(api.errText(err), 'bad'); M = list; draw(); setTimeout(autoDraft, car || !C?.vehicleId ? 0 : 1200); });
  quick(); pad();
  const kb = keyboard(document.documentElement, ta);
  return () => { s1?.(); s2?.(); kb(); };
}

/* ---------- 문의·예약 목록 ---------- */
async function leads(box, { me, parts = [] }) {
  const ALL = await listLeads(), L = ALL.filter(l => l.type !== 'sell'), today = koreaDay(Date.now()), st = { f: ['new', 'visit', 'call', 'all'].includes(parts[2]) ? parts[2] : 'open' };
  const OPEN = l => !['done', 'lost'].includes(l.status);
  // 후속 연락 = HOME '후속 연락'과 같은 분류. 연락일이 이른 순서로
  const PASS = { open: OPEN, new: l => l.status === 'new', visit: l => l.type === 'visit' && OPEN(l), call: l => consultKind(l, today) === 3, all: () => true };
  const draw = () => {
    let show = L.filter(PASS[st.f]);
    if (st.f === 'call') show = [...show].sort((a, b) => (a.nextAt || '9').localeCompare(b.nextAt || '9'));
    // 방문 예약은 접수 순이 아니라 방문하는 날짜 순(오늘 이후가 먼저, 지난 일정은 뒤에 최근 것부터, 날짜 없는 것은 맨 뒤)
    if (st.f === 'visit') { const k = l => `${visitDay(l)} ${l.detail?.slotTime || l.detail?.visitTime || ''}`, g = l => !visitDay(l) ? 2 : visitDay(l) >= today ? 0 : 1; show = [...show].sort((a, b) => g(a) - g(b) || (g(a) === 1 ? k(b).localeCompare(k(a)) : k(a).localeCompare(k(b)))); }
    set(box, html`${bar('상담문의')}<section class="pad">${seg('leads', me.owner)}
      <div class="filters filters--grid">${[['open', '진행 중'], ['new', '신규'], ['visit', '방문 예약'], ['call', '후속 연락'], ['all', '전체']].map(([k, t]) => html`<button type="button" data-f="${k}" aria-pressed="${st.f === k}">${t} <small>${L.filter(PASS[k]).length}</small></button>`)}</div>
      ${show.length ? html`<ul class="list">${show.map(l => { const tel = telHref(l.phone), nx = nextLabel(l, today); return html`<li class="lrow"><a class="row" href="#/talk/l/${l.id}"><span class="tag tag--${l.status === 'new' ? 'red' : l.type === 'visit' ? 'blue' : 'gray'}">${kindOf(l)}</span><span class="row__m"><b class="lname"><span>${l.name || '이름 없음'}</span>${(n => n ? html`<span class="tag tag--line" title="같은 번호 문의 ${n + 1}건">${n + 1}건</span>` : '')(samePhone(ALL, l).length)} <small class="muted">${LEAD_STATUS[l.type]?.[l.status] || l.status}</small></b><small>${nx ? html`<em class="${nx.due ? 'due' : ''}">${nx.t}</em> · ` : ''}${visitDay(l) ? `${dayShort(visitDay(l))} ${l.detail?.slotTime || l.detail?.visitTime || ''} · ` : ''}${l.vehicleName || l.detail?.topic || l.message || ''}</small></span><small class="muted">${ago(l.createdAt)}</small></a>${tel ? html`<a class="rbtn" href="${tel}" aria-label="${l.name || '고객'}에게 전화">${ic('call')}</a>` : ''}</li>`; })}</ul>` : empty('해당하는 문의가 없습니다')}
    </section>`);
  };
  box.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { st.f = b.dataset.f; keepF(`#/talk/leads/${st.f}`); draw(); } });
  draw();
}
// 다음 연락일 표시: 오늘·지남은 강조
function nextLabel(l, today) {
  if (!l.nextAt || ['done', 'lost', 'contract'].includes(l.status)) return null;
  const d = Math.round((Date.parse(l.nextAt) - Date.parse(today)) / 864e5);
  return d === 0 ? { t: '오늘 연락', due: true } : d < 0 ? { t: `연락 ${-d}일 지남`, due: true } : { t: `${l.nextAt.slice(5).replace('-', '/')} 연락` };
}

/* ---------- 문의 상세 ---------- */
// 고객이 차량 상세 ASK PARTNERS에서 물어본 것(summary 안 'ASK 질문: …')과 그 외 신청 내용을 나눈다
const splitAsk = t => { const s = String(t || ''), i = s.indexOf('ASK 질문: '); return i < 0 ? { rest: s, asks: [] } : { rest: s.slice(0, i).replace(/\s*·\s*$/, ''), asks: s.slice(i + 8).split(' / ').map(x => x.trim()).filter(Boolean) }; };
const tried = new Map();
// AI 통화 포인트: 진행 중인 문의를 처음 열 때 한 번 만든다(관리자 AI 예산, 이름·연락처는 보내지 않음).
// ASK 질문이 없어도 신청 종류·고른 항목·희망 조건을 글로 묶어 보낸다(v4.6)
const noteOf = l => { const d = l.detail || {};
  return [['신청', kindOf(l)], ['문의', d.topic], ['방문 목적', l.type === 'visit' && d.kind], ['희망 모델', [d.model, d.trim].filter(Boolean).join(' ')], ['예산', d.budget], ['연식', d.year], ['주행거리', d.km], ['색상', d.color], ['옵션', d.options], ['구매 시기', d.timing], ['방문 희망', [d.visitDate, d.visitTime].filter(Boolean).join(' ')]]
    .filter(([, v]) => v && String(v).trim()).map(([k, v]) => `${k}: ${v}`).join(' · '); };
async function makeNote(l) {
  const d = l.detail || {}, summary = [d.summary, noteOf(l)].filter(Boolean).join(' · ').slice(0, 500);
  const r = await (await import('../../admin/js/ai-service.js')).call('run', { task: 'leadnote', data: { id: l.vehicleId || '', type: l.type, purpose: d.purpose || '', summary, message: l.message || '' } });
  if (!r?.text?.need) throw new Error('AI가 정리하지 못했습니다');
  const aiNote = { need: r.text.need, first: r.text.first || [], at: Date.now() }; await updateLead(l.id, { aiNote }); return aiNote;
}
function visitCard(l, slots, smsLink = '') {
  const d = l.detail || {}, on = l.status === 'confirm' && d.slotDate, day = d.slotDate || d.visitDate || '', t = d.slotTime || d.visitTime || '';
  const list = slots.includes(t) || !/^\d\d:\d\d$/.test(t) ? slots : [...slots, t].sort();
  return html`<div class="card form vb" id="vb"><h2 class="h">방문 일정 ${on ? html`<small class="tag tag--blue">확정</small>` : html`<small class="tag tag--red">확정 대기</small>`}${on && smsLink ? html`<a class="vb__sms" href="${smsLink}">${ic('sms')}안내 문자</a>` : ''}</h2>
    <p class="muted">고객 요청: ${[d.visitDate, d.visitTime, d.kind].filter(Boolean).join(' · ') || '없음'}</p>
    <div class="grid2"><label class="f"><span>날짜</span><input type="date" name="d" value="${day}"></label><label class="f"><span>시간</span><select name="t"><option value="">선택</option>${list.map(x => html`<option value="${x}" ${x === t ? 'selected' : ''}>${x}</option>`)}</select></label></div>
    <div class="acts"><button class="btn" type="button" data-vb="cancel">${on ? '예약 취소' : '요청 취소'}</button><button class="btn btn--main" type="button" data-vb="ok">${on ? '이 시간으로 변경' : '이 시간으로 확정'}</button></div></div>`;
}
// 방문 안내 문자: 대표 휴대폰 문자 앱에 내용을 채워 연다(자동 발송 서비스는 쓰지 않는다)
const dayTxt = d => { const x = new Date(d + 'T00:00:00'); return isNaN(x) ? d : `${x.getMonth() + 1}월 ${x.getDate()}일(${'일월화수목금토'[x.getDay()]})`; };
const dayShort = d => { const x = new Date(d + 'T00:00:00'); return isNaN(x) ? d : `${x.getMonth() + 1}/${x.getDate()}(${'일월화수목금토'[x.getDay()]})`; };
function visitSms(l, kind, d, t, addr) {
  const n = l.name ? `${l.name}님, ` : '', when = [d && dayTxt(d), t].filter(Boolean).join(' ');
  if (kind === 'cancel') return `[PARTNERS] ${n}요청하신 방문 예약${when ? `(${when})` : ''}이 취소되었습니다.\n다른 시간이 필요하시면 이 번호로 편하게 연락 주세요.`;
  return [`[PARTNERS] ${n}방문 예약이 ${kind === 'change' ? '변경' : '확정'}되었습니다.`, `· 일시: ${when}`, l.vehicleName && `· 차량: ${l.vehicleName}`, addr && `· 장소: ${addr}`, '변경이 필요하시면 이 번호로 편하게 연락 주세요.'].filter(Boolean).join('\n');
}
function smsSheet(l, body, what) {
  const href = chat.smsHref(l.phone, body); if (!href) return;
  sheet(html`<h2>고객에게 ${what} 문자를 보낼까요?</h2><p class="muted">내용이 채워진 문자 앱이 열립니다. 보내기 전에 고칠 수 있어요.</p><p class="smsprev">${body}</p>
    <div class="sheet__btns"><button class="btn" type="button" data-close>닫기</button><a class="btn btn--main" href="${href}" data-close>문자 보내기</a></div>`);
}
// 진행 상태 버튼 이름(긴 것만 줄임). 신규·예약 확정은 버튼이 아니라 문의 접수·방문 일정 카드에서 정해진다
const SHORT = { follow: '후속 상담' };
const NEXT = [[1, '내일'], [3, '3일 후'], [7, '1주 후']];
const addDays = (n) => { const x = new Date(Date.now() + 9 * 36e5 + n * 864e5); return x.toISOString().slice(0, 10); };
// 같은 번호로 전에 들어온 문의·매입 접수·채팅(대표 계정만 채팅 포함). 접어 두고 필요할 때만 펼친다
function phoneLog(l, all) {
  const k = digits(l.phone), ls = samePhone(all, l), cs = k.length >= 9 ? (app.chats || []).filter(c => digits(c.phone) === k) : [];
  if (!ls.length && !cs.length) return '';
  const at = x => toMs(x.createdAt || x.lastAt), rows = [...ls.map(x => ({ x, t: at(x), h: x.type === 'sell' ? `#/talk/b/${x.id}` : `#/talk/l/${x.id}`, k: kindOf(x), s: (LEAD_STATUS[x.type] || LEAD_STATUS.buy)[x.status] || '', m: x.vehicleName || x.detail?.model || x.detail?.topic || x.message || '' })),
    ...cs.map(c => ({ x: c, t: toMs(c.lastAt), h: `#/talk/c/${c.id}`, k: '채팅', s: c.status === 'closed' ? '종료' : '진행 중', m: c.vehicleName || c.lastText || '' }))].sort((a, b) => b.t - a.t);
  return html`<details class="samep"><summary>같은 번호 기록 <b>${rows.length}건</b> <small class="muted">${[ls.length && `문의 ${ls.length}`, cs.length && `채팅 ${cs.length}`].filter(Boolean).join(' · ')}</small></summary>
    <ul>${rows.map(r => html`<li><a href="${r.h}"><span class="tag tag--gray">${r.k}</span><span class="samep__m">${r.m}</span><small class="muted">${r.s} · ${ago(r.x.createdAt || r.x.lastAt)}</small></a></li>`)}</ul></details>`;
}
async function lead(box, { alive }, id) {
  let ALL = [];
  const load = async () => (ALL = await listLeads()).find(x => x.id === id);
  let l = await load(); if (!alive()) return;
  markLeadRead(id);
  if (l?.type === 'sell') { location.replace(`#/talk/b/${id}`); return; }
  // 방문 예약: 대표가 요청 시간을 확인하고 확정·변경·취소한다(확정 시각은 고객 화면에서 닫힌다)
  const S = l?.type === 'visit' ? await import('../../admin/js/suite.js') : null, B = S ? await S.getBooking().catch(() => null) : null;
  const slots = B ? bookingTimes(B) : [];
  const addr = S ? (await api.getDealer().catch(() => null))?.address || '' : '';
  // 희망 매물: 지금 판매 중인 차 중 조건이 맞는 차(문자 한 번으로 안내)
  const VS = l?.type === 'want' ? await api.listVehicles().catch(() => []) : [], fit = () => l ? MT.carsFor(l, VS).map(v => ({ l, v })) : [];
  if (VS.length) MT.bind(box, fit, () => alive() && draw());
  // 회원 '지인 소개' 링크(?ref=코드)로 들어온 문의: 소개한 회원을 찾아 보여 준다(보상 약속 확인용)
  const rc = l?.src?.source === 'referral' && l.src.content || '', rm = rc ? await import('./members.js').then(m => m.memberByRef(rc)).catch(() => null) : null;
  const refBy = rc ? (rm ? `${rm.name || '회원'}님 소개${rm.memberNo ? ` (${rm.memberNo})` : ''}` : `회원 소개 코드 ${rc}`) : '';
  const draw = () => {
    if (!l) return set(box, html`${bar('문의', { back: '#/talk/leads' })}<section class="pad">${empty('삭제된 문의입니다')}</section>`);
    const d = l.detail || {}, tel = telHref(l.phone), sms = chat.smsHref(l.phone);
    const vis = !!S, info = [[l.type === 'sell' ? '차량' : '희망 모델', [d.model, d.trim].filter(Boolean).join(' ')], ['연식', d.year], ['예산', d.budget], ['방문', !vis && visitDay(l) && `${visitDay(l)} ${d.visitTime || ''}`], ['문의 내용', d.topic || l.message], ['주행거리', d.km && (/^\d+$/.test(d.km) ? `${num(d.km)}km` : d.km)], ['구분', l.type === 'sell' && d.kind], ['옵션', d.options], ['선호 색상', d.color], ['구매 시기', d.timing], ['소개', refBy && html`${refBy}${l.referPaid ? html` <span class="tag tag--gray">보상 지급 ${new Date(l.referPaid).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })}</span> <button type="button" class="linkbtn" data-rp="0">취소</button>` : ['contract', 'done'].includes(l.status) ? html` <button type="button" class="btn btn--sm" data-rp="1">보상 지급함</button>` : html` <small class="muted">계약하면 보상</small>`}`], ['사고', d.accident], ['희망가', d.price && `${num(d.price)}만원`], ['조건', d.purpose], ['신청 내용', splitAsk(d.summary).rest]].filter(x => x[1]);
    const asks = splitAsk(d.summary).asks, N = l.aiNote, canNote = !!N || !['done', 'lost'].includes(l.status);
    const pics = +(d.photos || 0);
    const opts = Object.entries(LEAD_STATUS[l.type] || LEAD_STATUS.buy).filter(([k]) => k !== 'new' && !(l.type === 'visit' && k === 'confirm'));
    set(box, html`${bar(kindOf(l), { back: '#/talk/leads' })}<section class="pad">
      <div class="card lhd"><div class="row"><span class="av">${(l.name || '고')[0]}</span><span class="row__m"><b>${l.name || '이름 없음'}</b><small class="muted">${telFmt(l.phone) || '연락처 없음'} · ${ago(l.createdAt)} 접수</small></span>
          ${tel ? html`<a class="rbtn rbtn--main" href="${tel}" aria-label="전화">${ic('call')}</a>` : ''}${sms ? html`<a class="rbtn" href="${sms}" aria-label="문자">${ic('sms')}</a>` : ''}</div>
        ${l.vehicleId ? html`<a class="carlink" href="#/car/${l.vehicleId}">${ic('cars')} ${l.vehicleName || '문의 차량'}</a>` : ''}
        ${phoneLog(l, ALL)}
        ${info.length ? html`<dl class="dl">${info.map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>` : ''}${pics ? html`<div class="lpics">${Array.from({ length: pics }, (_, i) => html`<img data-path="leads/${l.id}/${i}.jpg" alt="고객 차량 사진 ${i + 1}" loading="lazy">`)}</div>` : ''}</div>
      ${(M => M.length ? html`<div class="card mtc"><h2 class="h h--in">맞는 매물 <b>${M.length}대</b><small class="muted">문자 버튼으로 바로 안내</small></h2>${MT.rows(M, 'lead')}</div>` : '')(fit())}
      ${canNote ? html`<div class="card aino"><h2 class="h h--in">AI 통화 포인트</h2>${N ? html`<p><b>${N.need}</b></p>${N.first?.length ? html`<ul>${N.first.map(x => html`<li>${x}</li>`)}</ul>` : ''}<small class="muted">AI 정리예요. 숫자는 차량 정보로 한 번 더 확인하세요.</small>` : html`<p class="muted" id="ainost">${tried.get(id) || '정리하는 중…'}</p>${tried.get(id) ? html`<button class="btn" type="button" id="ainogo">다시 만들기</button>` : ''}`}
        ${asks.length ? html`<h3 class="aino__h">고객이 물어본 것</h3><ul class="aino__q">${asks.map(x => html`<li>${x}</li>`)}</ul>` : ''}</div>` : ''}
      ${S && ['new', 'confirm', 'follow'].includes(l.status) ? visitCard(l, slots, chat.smsHref(l.phone, visitSms(l, 'ok', d.slotDate, d.slotTime, addr))) : ''}
      <div class="card stq"><h2 class="h">진행 상태${opts.some(([k]) => k === l.status) ? '' : html` <small class="muted">지금: ${(LEAD_STATUS[l.type] || LEAD_STATUS.buy)[l.status] || l.status}</small>`}</h2>
        <div class="segs segs--${opts.length} segs--sm" role="radiogroup" aria-label="진행 상태" id="stq">${opts.map(([k, t]) => html`<label><input type="radio" name="st" value="${k}" ${k === l.status ? 'checked' : ''}><span>${SHORT[k] || t}</span></label>`)}</div></div>
      <details class="card fold" ${vis ? '' : 'open'}><summary>다음 연락일 · 메모${l.log?.length ? html` <small class="muted">기록 ${l.log.length}</small>` : ''}</summary><form class="form" id="lf">
        <div class="f"><span class="f__row">다음 연락일<span class="nx">${NEXT.map(([n, t]) => html`<button type="button" data-nx="${n}">${t}</button>`)}</span></span><input type="date" name="nextAt" value="${l.nextAt || ''}" aria-label="다음 연락일"></div>
        <label class="f"><span>상담 메모 추가</span><textarea name="note" rows="2" placeholder="예: 통화함. 주말 시승 희망"></textarea></label>
        <button class="btn btn--main btn--block" type="submit">저장</button></form>
      ${l.log?.length ? html`<h2 class="h">상담 기록</h2><ol class="log">${[...l.log].reverse().map(x => html`<li><small class="muted">${new Date(x.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · ${x.by}</small><p>${x.text}</p></li>`)}</ol>` : ''}</details>
    </section>`);
    hydrate(box);
    const gen = async () => { tried.set(id, ''); try { l.aiNote = await makeNote(l); } catch (err) { tried.set(id, err?.message || '정리하지 못했어요.'); } if (alive()) draw(); };
    if (canNote && !N && !tried.has(id)) gen();
    $('#ainogo', box)?.addEventListener('click', () => { tried.delete(id); draw(); });
    // 지인 소개 보상: 계약·출고 후 대표가 지급하면 한 번 눌러 기록(소개 회원과 날짜가 문의 기록에 남는다)
    $('[data-rp]', box)?.addEventListener('click', e => { const on = e.currentTarget.dataset.rp === '1';
      busy(e.currentTarget, '저장 중…', async () => { try { await updateLead(id, { referPaid: on ? Date.now() : null }, on ? `지인 소개 보상 지급: ${refBy}` : '지인 소개 보상 지급 취소'); l = await load(); if (alive()) draw(); } catch (err) { toast(api.errText(err), 'bad'); } }); });
    $('#vb', box)?.addEventListener('click', e => {
      const b = e.target.closest('[data-vb]'); if (!b) return;
      const f = $('#vb', box), d = f.querySelector('[name=d]').value, t = f.querySelector('[name=t]').value, cancel = b.dataset.vb === 'cancel';
      if (!cancel && (!d || !t)) return toast('날짜와 시간을 골라 주세요', 'bad');
      const before = l, was = l.status === 'confirm' && l.detail?.slotDate, od = l.detail?.slotDate || l.detail?.visitDate || '', ot = l.detail?.slotTime || l.detail?.visitTime || '';
      busy(b, cancel ? '취소 중…' : '확정 중…', async () => {
        try {
          await S.bookLead(l, cancel ? null : { d, t }, { status: cancel ? 'lost' : 'confirm' }, cancel ? '예약 취소' : `예약 확정: ${d} ${t}`);
          toast(cancel ? '예약을 취소했습니다. 그 시간이 다시 열립니다' : '예약을 확정했습니다'); l = await load(); if (alive()) draw();
          if (alive()) smsSheet(before, cancel ? visitSms(before, 'cancel', od, ot) : visitSms(before, was ? 'change' : 'ok', d, t, addr), cancel ? '취소 안내' : was ? '변경 안내' : '확정 안내');
        } catch (err) { toast(err instanceof S.SlotTaken ? err.message : api.errText(err), 'bad'); }
      });
    });
    $('#lf', box).addEventListener('click', e => { const b = e.target.closest('[data-nx]'); if (b) $('#lf', box).nextAt.value = addDays(+b.dataset.nx); });
    // 진행 상태: 누르면 바로 저장(종료·취소만 한 번 더 묻는다)
    $('#stq', box).addEventListener('change', async e => {
      const k = e.target.value, name = (LEAD_STATUS[l.type] || LEAD_STATUS.buy)[k], lost = k === 'lost', booked = S && lost && l.status !== 'lost';
      if (lost && !await ask(booked ? '예약을 취소할까요?' : `${name}로 바꿀까요?`, booked ? '그 시간이 다시 열립니다.' : '진행 중 목록에서 빠집니다.', name, true)) { if (alive()) draw(); return; }
      $$('#stq input', box).forEach(x => { x.disabled = true; });
      const before = l, od = l.detail?.slotDate || l.detail?.visitDate || '', ot = l.detail?.slotTime || l.detail?.visitTime || '';
      try {
        if (booked) await S.bookLead(l, null, { status: 'lost' }, '예약 취소'); else await updateLead(id, { status: k }, `상태: ${name}`);
        const F = $('#lf', box), keep = F && { n: F.nextAt.value, t: F.note.value }; // 적어 두던 연락일·메모는 그대로
        toast(`진행 상태: ${name}`); l = await load(); if (alive()) { draw(); if (keep) { $('#lf', box).nextAt.value = keep.n; $('#lf', box).note.value = keep.t; } }
        if (booked && alive()) smsSheet(before, visitSms(before, 'cancel', od, ot), '취소 안내');
      } catch (err) { toast(api.errText(err), 'bad'); if (alive()) draw(); }
    });
    $('#lf', box).onsubmit = e => {
      e.preventDefault(); const f = e.target, note = f.note.value.trim(), patch = { nextAt: f.nextAt.value || '' };
      busy($('[type=submit]', f), '저장 중…', async () => {
        try { await updateLead(id, patch, note || (patch.nextAt !== (l.nextAt || '') ? `다음 연락일: ${patch.nextAt || '없음'}` : '')); toast('저장했습니다'); l = await load(); if (alive()) draw(); }
        catch (err) { toast(api.errText(err), 'bad'); }
      });
    };
  };
  draw();
}
