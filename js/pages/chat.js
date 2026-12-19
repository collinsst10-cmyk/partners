// 대표와 상담하기(고객): 이름과 첫 질문으로 시작하고, 대표 답장은 이 화면에 실시간으로 도착한다
import { $, set, html, esc, raw, loading, toast, toMs } from '../core/util.js';
import * as api from '../core/public-api.js';
import { configured, demo } from '../core/firebase.js';
import { CONSENT, fullName } from '../core/model.js';
import { contactLinks } from '../core/detail.js';
import { track, sid } from '../core/track.js';
import * as C from '../core/chat.js';
import { to } from '../core/site.js';

const lines = t => raw(esc(t).replace(/\n/g, '<br>'));
export default async function (root, ctx) {
  const { home, dealer: d } = ctx, c = contactLinks(d, home), q = new URLSearchParams(location.search);
  const boss = d?.name ? `${d.name} 대표` : '대표';
  const sms = C.smsHref(d?.phone, `[${home.brandName} 상담] `);
  // 문자·전화·카카오톡: 채팅이 어려울 때 쓰는 작은 링크 한 줄(v4.46)
  const alt = () => c.tel || c.kakao || sms ? html`<p class="chat__alt"><span>채팅이 어려우면</span>${sms ? html`<a href="${sms}">문자</a>` : ''}${c.tel ? html`<a href="${c.tel}">전화</a>` : ''}${c.kakao ? html`<a href="${c.kakao}" target="_blank" rel="noopener">카카오톡</a>` : ''}</p>` : '';
  // 머리: 대표 사진·이름, 지금 상담 가능(상담문의 화면과 같은 표시)이면 초록 점, 아니면 상담 시간
  const shell = body => set(root, html`<section class="pg pg--form pg--chat"><div class="chat__head">
      ${d?.photoUrl ? html`<img src="${d.photoUrl}" alt="" width="44" height="44">` : html`<span class="chat__ava" aria-hidden="true">${(d?.name || 'P').slice(0, 1)}</span>`}
      <div><h1>대표와 채팅</h1><p id="chlive">${boss}가 직접 답해요${d?.hours ? html`<small> · ${d.hours}</small>` : ''}<span> · 지금 상담 가능</span></p></div></div>${body}${alt()}</section>`);
  const liveMark = () => C.watchLive(x => { const p = $('#chlive', root); if (p) p.classList.toggle('is-live', C.liveOn(x)); }).then(s => addEventListener('pagehide', () => s?.(), { once: true })).catch(() => {});
  // ?q=자주 묻는 질문, ?cb=1 전화 예약(상담문의 화면에서 들어온다)
  const quick = C.QUICK[q.get('q')]?.[1] || '', cb = q.get('cb') === '1';
  const off = msg => shell(html`<div class="formoff"><b>${msg}</b><span class="muted">아래 문자, 전화, 카카오톡으로 연락하시면 대표가 바로 답합니다.</span></div>`);

  if (!configured) return off('판매 준비 중입니다.');
  let me, mine = null, acct = null;
  try { me = await C.guest(); [mine, acct] = await Promise.all([C.myConsult(me), C.account().catch(() => null)]); }
  catch (e) { console.error(e); return off('지금은 채팅 상담을 열 수 없습니다.'); }
  // 마친 상담은 '새로 상담하기'(?new=1)를 누르기 전까지 그대로 보여 준다
  if (mine && !(mine.status === 'closed' && q.get('new') === '1' && home.formsOpen === true)) return room(mine.id);
  if (home.formsOpen !== true) return off('지금은 채팅 상담을 받지 않습니다.');

  // 문의 차량(?v=)이 있으면 함께 보낸다
  let vehicle = null; const vid = q.get('v') || '';
  if (/^[a-z0-9]{6,40}$/.test(vid)) try { const x = await api.getCarInfo(vid); if (x) vehicle = { id: vid, name: `${fullName(x)} (${x.stockNo})`.slice(0, 80) }; } catch (e) { console.error(e); }
  const topic0 = ['buy', 'sell', 'other'].includes(q.get('topic')) ? q.get('topic') : q.get('q') === 'sell' ? 'sell' : vehicle ? 'buy' : '';
  // 한 화면: 주제 → 이름·연락처 한 줄 → 질문 → 동의 한 줄(자세히는 펼쳐 보기) → 보내기
  shell(html`<form class="chat__start" novalidate>
    ${vehicle ? html`<p class="lead__car">문의 차량 <b>${vehicle.name}</b></p>` : ''}
    ${cb ? html`<div class="chips chips--type" role="group" aria-label="전화 받기 편한 시간">${Object.entries(C.CALLBACK).map(([k, l], i) => html`<button type="button" data-slot="${k}" aria-pressed="${!i}">${l}</button>`)}</div>` : ''}
    <div class="chips chips--type" role="group" aria-label="상담 주제">${Object.entries(C.TOPICS).filter(([k]) => k !== 'wish').map(([k, l]) => html`<button type="button" data-topic="${k}" aria-pressed="${k === topic0}">${l}</button>`)}</div>
    <div class="chat__who"><label class="fld"><span class="sr">이름(필수)</span><input name="name" maxlength="40" autocomplete="name" required placeholder="이름"></label>
    <label class="fld"><span class="sr">연락처(${cb ? '필수' : '선택'})</span><input name="phone" type="tel" inputmode="tel" maxlength="16" autocomplete="tel" placeholder="${cb ? '연락처' : '연락처 (선택)'}" value="${acct?.phone || ''}"></label></div>
    <label class="fld"><span class="sr">${cb ? '미리 전할 말(선택)' : '질문(필수)'}</span><textarea name="text" rows="3" maxlength="900" placeholder="${cb ? '예: 배터리 상태와 할부 조건을 전화로 듣고 싶어요' : '예: 이 차량 배터리 상태와 사고 이력이 궁금해요'}">${quick}</textarea></label>
    <div class="consent chat__ok"><label><input type="checkbox" name="consent" required><span>개인정보 수집·이용 동의 <i>필수</i></span></label>
      <details><summary aria-label="개인정보 수집·이용 자세히">자세히</summary><dl><div><dt>수집 항목</dt><dd>이름, 연락처(선택), 상담 대화</dd></div><div><dt>이용 목적</dt><dd>${CONSENT.purpose}</dd></div><div><dt>보유 기간</dt><dd>${CONSENT.keep}</dd></div></dl><p>${CONSENT.deny}</p></details></div>
    <p class="err" role="alert"></p><button class="btn btn--light chat__go">${cb ? '전화 예약하기' : '대표에게 보내기'}</button></form>`);
  liveMark();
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

  // 대화방(v4.59 카톡 느낌): 화면 전체를 쓰는 대화방. 위 머리줄(뒤로·대표·전화)과 아래 입력줄은 고정, 가운데 대화만 넘긴다.
  // 키보드가 열리면 보이는 높이(visualViewport)에 맞춰 줄어들어 머리줄이 밀려 올라가지 않는다. 사이트 머리줄·하단 탭은 숨긴다
  async function room(id) {
    try { localStorage.setItem('pc.chat', id); } catch { /* */ }
    const prof = await api.getRepresentativeProfile?.().catch(() => null);
    const ava = prof?.mascotUrl || d?.photoUrl || to('assets/brand/partners-mascot.webp');
    const avaEl = cls => html`<img class="${cls}" src="${ava}" alt="" width="40" height="40" decoding="async">`;
    const I = { back: raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4l-8 8 8 8"/></svg>'), tel: raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>'),
      send: raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>'), bell: raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0"/></svg>'), x: raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>') };
    set(root, html`<section class="kt" id="kt" aria-label="대표와 채팅">
      <header class="kt__top"><a class="kt__ic" href="${to('contact/')}" aria-label="상담문의로">${I.back}</a>${avaEl('kt__ava')}
        <div class="kt__who"><b>${boss}</b><small id="chlive">${d?.hours ? `상담 시간 ${d.hours}` : '직접 답해요'}<span>지금 상담 가능</span></small></div>
        ${c.tel ? html`<a class="kt__ic" href="${c.tel}" aria-label="전화 상담">${I.tel}</a>` : ''}</header>
      <div class="kt__push" id="chp" hidden>${I.bell}<span>답장 오면 알림 받기</span><button type="button" data-push>받기</button><button type="button" class="kt__x" data-nopush aria-label="알림 받지 않기">${I.x}</button></div>
      <ol class="kt__log" id="log" aria-live="polite"><li class="kt__sys">${loading(2)}</li></ol>
      <p class="kt__state" id="cst"></p>
      <form class="kt__box" id="box"><label class="sr" for="msg">메시지</label><textarea id="msg" rows="1" maxlength="1000" placeholder="메시지 입력" enterkeyhint="send"></textarea><button class="kt__send" type="submit" aria-label="보내기" disabled>${I.send}</button></form></section>`);
    document.documentElement.classList.add('kt-on'); scrollTo(0, 0); liveMark();
    const kt = $('#kt'), log = $('#log'), box = $('#box'), msg = $('#msg'), cst = $('#cst'), sendB = $('.kt__send', box);
    // 보이는 높이에 맞춘다(iOS 키보드: 화면 전체가 밀려 올라가지 않게 위치·높이를 함께 고친다)
    // v5.180: 홈 화면 앱(iOS 26)에서는 키보드가 열릴 때 innerHeight도 함께 줄어 키보드를 못 알아챘다 → 입력창 초점 + 처음 높이 대비로 판단.
    // 키보드가 열려 있으면 아래 안전 여백(홈 막대 자리)을 없애 입력줄이 키보드에 바로 붙는다(카톡처럼)
    const vv = window.visualViewport; let full = Math.max(innerHeight, vv?.height || 0);
    const fitV = () => {
      if (!vv) return; const foc = document.activeElement === msg;
      if (!foc) full = Math.max(full, vv.height);
      const kb = foc && (full - vv.height > 120 || innerHeight - vv.height > 120 || screen.height - vv.height > 260);
      kt.style.top = vv.offsetTop + 'px'; kt.style.height = vv.height + 'px'; kt.classList.toggle('is-kb', kb);
    };
    vv?.addEventListener('resize', fitV); vv?.addEventListener('scroll', fitV);
    msg.addEventListener('focus', () => { fitV(); setTimeout(fitV, 350); }); msg.addEventListener('blur', () => setTimeout(fitV, 50)); fitV();
    // 맨 아래를 보고 있었다면 키보드·입력줄 높이가 바뀌어도 마지막 메시지가 가려지지 않게 맨 아래에 붙인다
    let stick = true;
    log.addEventListener('scroll', () => { stick = log.scrollHeight - log.scrollTop - log.clientHeight < 40; }, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(() => { if (stick) log.scrollTop = log.scrollHeight; }).observe(log);
    // 대화 영역을 누르면 키보드를 내린다(카톡처럼). 글자·링크를 누를 때는 그대로
    log.addEventListener('click', e => { if (!e.target.closest('a,button') && !getSelection()?.toString()) msg.blur(); });
    // 쓰다 만 글은 이 기기에 남겨 두었다가 다시 열면 이어서 쓴다
    const DK = 'pc.chatdraft.' + id, draft = v => { try { v ? localStorage.setItem(DK, v) : localStorage.removeItem(DK); } catch { /* */ } };
    try { msg.value = quick || localStorage.getItem(DK) || ''; } catch { if (quick) msg.value = quick; }
    let consult = null, list = [];
    const day = t => { const m = toMs(t); return m ? new Date(m).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }) : ''; };
    const draw = () => {
      const near = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
      // 대표가 아직 읽지 않은 내 글에는 '1'(대표가 마지막으로 답한 뒤 보낸 글)
      const lastO = list.map(m => m.from).lastIndexOf('o'), unread = consult?.ownerNew === true;
      const rows = []; let pd = '';
      list.forEach((m, i) => {
        const dd = day(m.at); if (dd && dd !== pd) { rows.push(html`<li class="kt__day"><span>${dd}</span></li>`); pd = dd; }
        const me = m.from !== 'o', pv = list[i - 1], nx = list[i + 1], t = C.clock(m.at);
        const head = !me && (!pv || pv.from !== 'o' || C.clock(pv.at) !== t || day(pv.at) !== dd);
        const tail = !nx || (nx.from !== 'o') !== me || C.clock(nx.at) !== t;
        const meta = html`<span class="kt__meta">${me && unread && i > lastO ? html`<i>1</i>` : ''}${tail ? html`<time>${t.replace(/^.*\s(오[전후])/, '$1')}</time>` : ''}</span>`;
        rows.push(me ? html`<li class="kt__m kt__m--me${tail ? '' : ' is-cont'}">${meta}<p>${lines(m.text)}</p></li>`
          : html`<li class="kt__m kt__m--o${head ? ' is-head' : ''}${tail ? '' : ' is-cont'}">${head ? avaEl('kt__mava') : html`<span class="kt__mava" aria-hidden="true"></span>`}<div>${head ? html`<b>${boss}</b>` : ''}<div class="kt__row"><p>${lines(m.text)}</p>${meta}</div></div></li>`);
      });
      set(log, html`${list.length ? rows : html`<li class="kt__sys">${loading(2)}</li>`}`);
      if (near || !draw.once) log.scrollTop = log.scrollHeight; draw.once = true;
    };
    const closed = () => consult?.status === 'closed';
    /* 답장 알림(v4.46): 첫 글을 보낸 뒤 한 번만 묻는다. '받기'를 누를 때만 휴대폰 알림 허용을 묻고 이 대화에 기기 토큰을 남긴다.
       닫으면 이 기기에서는 다시 묻지 않는다. 아이폰은 홈 화면에 추가한 앱에서만 받을 수 있어 그때만 보인다 */
    const P = await import('../core/push.js').catch(() => null), chp = $('#chp'), NO = 'pc.chatpush';
    const asked = () => { try { return localStorage.getItem(NO) === 'no'; } catch { return false; } };
    const pushUi = () => { chp.hidden = !(P?.pushState() === 'ok' && consult && !closed() && !consult.pushToken && !asked() && list.some(m => m.from === 'c')); };
    chp.addEventListener('click', async e => {
      if (e.target.closest('[data-nopush]')) { try { localStorage.setItem(NO, 'no'); } catch { /* */ } chp.hidden = true; return; }
      const b = e.target.closest('[data-push]'); if (!b) return; b.disabled = true;
      try { const t = await P.deviceToken(); if (!t) throw new Error('이 기기에서는 알림을 받을 수 없어요'); await C.setPush(id, t); toast('대표가 답장하면 알려 드릴게요'); chp.hidden = true; }
      catch (x) { console.error(x); track('cta', { page: 'push-fail', v: String(x?.code || x?.name || 'err').slice(0, 40) }); toast(P.pushErr(x), 'bad'); b.disabled = false; }
    });
    // 알림을 켠 기기에서 다시 열면 바뀐 토큰만 조용히 고친다(허용 창은 띄우지 않는다)
    let tokFix = false;
    const fixTok = () => { if (tokFix || !consult?.pushToken || !P) return; tokFix = true; P.deviceToken(true).then(t => t && t !== consult.pushToken && C.setPush(id, t)).catch(() => {}); };
    const stUnsub = await C.watchConsult('guest', id, x => {
      consult = x; if (!x) return;
      set(cst, closed() ? html`대표가 상담을 마쳤습니다. ${home.formsOpen === true ? html`<a class="link" href="?new=1">새로 상담하기</a>` : '더 궁금한 점은 전화로 연락해 주세요.'}` : demo ? '예시 미리보기: 실제로 보내지 않으며 대표 답장도 예시입니다.' : '');
      box.hidden = closed(); draw(); pushUi(); fixTok();
      if (x.custNew && document.visibilityState === 'visible') C.seen('guest', id).catch(() => {});
    });
    const unsub = await C.watchMessages('guest', id, (m, e) => { if (e) { console.error(e); cst.textContent = '연결이 끊겼습니다. 새로고침해 주세요.'; return; } list = m; draw(); pushUi(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && consult?.custNew) C.seen('guest', id).catch(() => {}); });
    addEventListener('pagehide', () => { unsub?.(); stUnsub?.(); }, { once: true });
    const grow = () => { msg.style.height = 'auto'; msg.style.height = Math.min(msg.scrollHeight, 120) + 'px'; sendB.disabled = !msg.value.trim(); draft(msg.value.trim() ? msg.value : ''); };
    msg.addEventListener('input', grow); grow();
    // 휴대폰은 카톡처럼 키보드 Enter = 줄바꿈, 보내기는 노란 버튼. PC에서는 Enter로 보내고 Shift+Enter로 줄을 바꾼다. 한글 조합 중에는 보내지 않는다
    if (!matchMedia('(hover:hover)').matches) msg.setAttribute('enterkeyhint', 'enter');
    msg.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover:hover)').matches) { e.preventDefault(); box.requestSubmit(); } });
    // 보내기를 눌러도 키보드가 내려가지 않게(입력창 초점 유지)
    sendB.addEventListener('pointerdown', e => e.preventDefault());
    box.onsubmit = async e => {
      e.preventDefault(); const t = msg.value.trim(); if (!t || closed()) return;
      sendB.disabled = true; msg.value = ''; grow(); stick = true;
      try { await C.send('guest', id, t); log.scrollTop = log.scrollHeight; }
      catch (x) { console.error(x); msg.value = t; grow(); cst.textContent = '보내지 못했습니다. 연결을 확인하고 다시 보내 주세요.'; }
    };
  }
}
