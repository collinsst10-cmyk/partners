// 대표와 상담하기(고객): 이름과 첫 질문으로 시작하고, 대표 답장은 이 화면에 실시간으로 도착한다
import { $, set, html, esc, raw, loading } from '../core/util.js';
import * as api from '../core/public-api.js';
import { configured, demo } from '../core/firebase.js';
import { CONSENT, fullName } from '../core/model.js';
import { contactLinks } from '../core/detail.js';
import { track, sid } from '../core/track.js';
import * as C from '../core/chat.js';

const lines = t => raw(esc(t).replace(/\n/g, '<br>'));
export default async function (root, ctx) {
  const { home, dealer: d } = ctx, c = contactLinks(d, home), q = new URLSearchParams(location.search);
  const boss = d?.name ? `${d.name} 대표` : '대표';
  const sms = C.smsHref(d?.phone, `[${home.brandName} 상담] `);
  const alt = () => c.tel || c.kakao || sms ? html`<div class="chat__alt">${sms ? html`<a href="${sms}">문자 보내기</a>` : ''}${c.tel ? html`<a href="${c.tel}">전화</a>` : ''}${c.kakao ? html`<a href="${c.kakao}" target="_blank" rel="noopener">카카오톡</a>` : ''}</div>` : '';
  const shell = body => set(root, html`<section class="pg pg--form pg--chat"><div class="chat__head">
      ${d?.photoUrl ? html`<img src="${d.photoUrl}" alt="" width="52" height="52">` : html`<span class="chat__ava" aria-hidden="true">${(d?.name || 'P').slice(0, 1)}</span>`}
      <div><h1>대표와 상담하기</h1><p>${boss}가 직접 답합니다${d?.hours ? ` · 상담 시간 ${d.hours}` : ''}</p></div></div>${body}${alt()}</section>`);
  // ?q=자주 묻는 질문, ?cb=1 전화 예약(상담문의 화면에서 들어온다)
  const quick = C.QUICK[q.get('q')]?.[1] || '', cb = q.get('cb') === '1';
  const off = msg => shell(html`<div class="formoff"><b>${msg}</b><span class="muted">아래 문자, 전화, 카카오톡으로 연락하시면 대표가 바로 답합니다.</span></div>`);

  if (!configured) return off('판매 준비 중입니다.');
  let me, mine = null;
  try { me = await C.guest(); mine = await C.myConsult(me); }
  catch (e) { console.error(e); return off('지금은 채팅 상담을 열 수 없습니다.'); }
  // 마친 상담은 '새로 상담하기'(?new=1)를 누르기 전까지 그대로 보여 준다
  if (mine && !(mine.status === 'closed' && q.get('new') === '1' && home.formsOpen === true)) return room(mine.id);
  if (home.formsOpen !== true) return off('지금은 채팅 상담을 받지 않습니다.');

  // 문의 차량(?v=)이 있으면 함께 보낸다
  let vehicle = null; const vid = q.get('v') || '';
  if (/^[a-z0-9]{6,40}$/.test(vid)) try { const x = await api.getCarInfo(vid); if (x) vehicle = { id: vid, name: `${fullName(x)} (${x.stockNo})`.slice(0, 80) }; } catch (e) { console.error(e); }
  const topic0 = ['buy', 'sell', 'other'].includes(q.get('topic')) ? q.get('topic') : q.get('q') === 'sell' ? 'sell' : vehicle ? 'buy' : '';
  shell(html`<form class="chat__start" novalidate>
    <p class="lead-p">${cb ? `전화 받기 편한 시간과 연락처를 남겨 주시면 ${boss}가 직접 전화드립니다.` : `궁금한 점을 남기면 ${boss}가 이 화면으로 답장합니다. 연락처를 남기면 답장 소식을 문자로도 받을 수 있습니다.`}</p>
    ${vehicle ? html`<p class="lead__car">문의 차량 <b>${vehicle.name}</b></p>` : ''}
    ${cb ? html`<div class="chips chips--type" role="group" aria-label="전화 받기 편한 시간">${Object.entries(C.CALLBACK).map(([k, l], i) => html`<button type="button" data-slot="${k}" aria-pressed="${!i}">${l}</button>`)}</div>` : ''}
    <div class="chips chips--type" role="group" aria-label="상담 주제">${Object.entries(C.TOPICS).filter(([k]) => k !== 'wish').map(([k, l]) => html`<button type="button" data-topic="${k}" aria-pressed="${k === topic0}">${l}</button>`)}</div>
    <div class="lead__grid"><label class="fld"><span>이름 <i>필수</i></span><input name="name" maxlength="40" autocomplete="name" required></label>
    <label class="fld"><span>연락처 <i>${cb ? '필수' : '선택'}</i></span><input name="phone" type="tel" inputmode="tel" maxlength="16" autocomplete="tel" placeholder="010-0000-0000"><small>${cb ? '대표가 이 번호로 전화드립니다' : '답장이 오면 문자로 알려 드릴 때만 씁니다'}</small></label>
    <label class="fld fld--w"><span>${cb ? '미리 전할 말' : '첫 질문'} <i>${cb ? '선택' : '필수'}</i></span><textarea name="text" rows="4" maxlength="900" placeholder="${cb ? '예: 배터리 상태와 할부 조건을 전화로 듣고 싶습니다' : '예: 이 차량 배터리 상태와 사고 이력이 궁금합니다'}">${quick}</textarea></label></div>
    <div class="consent"><label><input type="checkbox" name="consent" required><span>개인정보 수집·이용에 동의합니다 <i>필수</i></span></label>
      <dl><div><dt>수집 항목</dt><dd>이름, 연락처(선택), 상담 대화</dd></div><div><dt>이용 목적</dt><dd>${CONSENT.purpose}</dd></div><div><dt>보유 기간</dt><dd>${CONSENT.keep}</dd></div></dl><p>${CONSENT.deny}</p></div>
    <p class="err" role="alert"></p><button class="btn btn--light chat__go">${cb ? '전화 예약하기' : '대표에게 보내기'}</button></form>`);
  const f = $('.chat__start', root), err = $('.err', f);
  let topic = topic0, slot = 'am';
  f.addEventListener('click', e => {
    const t = e.target.closest('[data-slot]'); if (t) { slot = t.dataset.slot; f.querySelectorAll('[data-slot]').forEach(x => x.setAttribute('aria-pressed', x.dataset.slot === slot)); return; }
    const b = e.target.closest('[data-topic]'); if (!b) return; topic = topic === b.dataset.topic ? '' : b.dataset.topic; f.querySelectorAll('[data-topic]').forEach(x => x.setAttribute('aria-pressed', x.dataset.topic === topic)); });
  f.onsubmit = async e => {
    e.preventDefault(); err.textContent = '';
    const name = f.name.value.trim(), phone = f.phone.value.replace(/\D/g, ''), memo = f.text.value.trim();
    const text = cb ? `[전화 예약] ${C.CALLBACK[slot]}에 전화 부탁드립니다.${memo ? `\n${memo}` : ''}` : memo;
    const bad = (el, m) => { err.textContent = m; el.focus(); };
    if (!name) return bad(f.name, '이름을 입력해 주세요.');
    if (cb && !phone) return bad(f.phone, '전화받을 연락처를 입력해 주세요.');
    if (phone && !/^0\d{8,11}$/.test(phone)) return bad(f.phone, '연락처를 확인해 주세요.');
    if (!text) return bad(f.text, '질문을 입력해 주세요.');
    if (!f.consent.checked) return bad(f.consent, '개인정보 수집·이용 동의가 필요합니다.');
    const btn = $('.chat__go', f); btn.disabled = true; btn.textContent = '보내는 중';
    try {
      const id = await C.start(me, { name, phone, topic, vehicleId: vehicle?.id, vehicleName: vehicle?.name, sid }, text);
      track('chat', { page: 'chat', v: vehicle?.id || '' });
      room(id);
    } catch (x) { console.error(x); err.textContent = '보내지 못했습니다. 잠시 후 다시 시도하거나 문자·전화로 연락해 주세요.'; btn.disabled = false; btn.textContent = cb ? '전화 예약하기' : '대표에게 보내기'; }
  };

  // 대화방: 메시지와 대화 상태를 실시간으로 받는다
  async function room(id) {
    shell(html`<div class="chat" aria-live="polite"><ol class="chat__log" id="log"><li class="chat__note">${loading(2)}</li></ol>
      <p class="chat__state" id="cst"></p>
      <form class="chat__box" id="box"><label class="sr" for="msg">메시지</label><textarea id="msg" rows="1" maxlength="1000" placeholder="메시지를 입력하세요" enterkeyhint="send"></textarea><button class="btn btn--light" type="submit">보내기</button></form></div>`);
    scrollTo(0, 0);
    const log = $('#log'), box = $('#box'), msg = $('#msg'), cst = $('#cst');
    if (quick) msg.value = quick;
    let consult = null, list = [];
    const draw = () => {
      const near = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
      set(log, html`${list.length ? '' : html`<li class="chat__note">${loading(2)}</li>`}${list.map(m => html`<li class="msg msg--${m.from === 'c' ? 'me' : 'boss'}">${m.from === 'o' ? html`<b>${boss}</b>` : ''}<p>${lines(m.text)}</p><time>${C.clock(m.at)}</time></li>`)}`);
      const last = list.at(-1);
      if (last?.from === 'c' && consult) log.insertAdjacentHTML('beforeend', String(html`<li class="chat__note">${consult.ownerNew ? `${boss}에게 전달했습니다. 확인하면 이 화면으로 답장합니다.` : '대표가 확인했습니다'}</li>`));
      if (near || !draw.once) log.scrollTop = log.scrollHeight; draw.once = true;
    };
    const closed = () => consult?.status === 'closed';
    const stUnsub = await C.watchConsult('guest', id, x => {
      consult = x; if (!x) return;
      set(cst, closed() ? html`대표가 상담을 마쳤습니다. ${home.formsOpen === true ? html`<a class="link" href="?new=1">새로 상담하기</a>` : '더 궁금한 점은 문자나 전화로 연락해 주세요.'}` : demo ? '예시 미리보기: 실제로 보내지 않으며 대표 답장도 예시입니다.' : '');
      box.hidden = closed(); draw();
      if (x.custNew && document.visibilityState === 'visible') C.seen('guest', id).catch(() => {});
    });
    const unsub = await C.watchMessages('guest', id, (m, e) => { if (e) { console.error(e); cst.textContent = '연결이 끊겼습니다. 새로고침해 주세요.'; return; } list = m; draw(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && consult?.custNew) C.seen('guest', id).catch(() => {}); });
    addEventListener('pagehide', () => { unsub?.(); stUnsub?.(); }, { once: true });
    const grow = () => { msg.style.height = 'auto'; msg.style.height = Math.min(msg.scrollHeight, 140) + 'px'; };
    msg.addEventListener('input', grow);
    // PC에서는 Enter로 보내고 Shift+Enter로 줄을 바꾼다. 한글 조합 중에는 보내지 않는다
    msg.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover:hover)').matches) { e.preventDefault(); box.requestSubmit(); } });
    box.onsubmit = async e => {
      e.preventDefault(); const t = msg.value.trim(); if (!t || closed()) return;
      const b = $('button', box); b.disabled = true;
      try { await C.send('guest', id, t); msg.value = ''; grow(); msg.focus(); }
      catch (x) { console.error(x); cst.textContent = '보내지 못했습니다. 연결을 확인하고 다시 보내 주세요.'; }
      b.disabled = false;
    };
  }
}
