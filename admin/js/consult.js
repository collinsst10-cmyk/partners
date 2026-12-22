// 대표와 상담하기(대표 답변 공간): 대표 계정만 열 수 있다. 서버 규칙도 대표(users.owner == true)만 읽고 쓰게 막는다
import { $, $$, html, raw, set, esc, toast, telHref } from '../../js/core/util.js';
import { head, empty, confirmBox, act } from './kit.js';
import * as api from './api.js';
import * as C from '../../js/core/chat.js';

const lines = t => raw(esc(t).replace(/\n/g, '<br>'));
const phoneText = p => p ? String(p).replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3') : '';
export default async function (box, { alive, q }) {
  const me = api.currentUser();
  if (!me?.owner) return set(box, html`${head('대표와 상담하기')}${empty('대표 계정만 열 수 있습니다', '고객 상담 대화와 답변은 대표 계정에만 열립니다. 대표 지정은 Firebase 콘솔의 users 문서에서 owner 값을 true로 바꿔서 합니다(→ SETUP.md).')}`);
  // 쓰다 만 답변: 다른 고객을 보고 돌아와도 이어서 쓴다(이 화면을 쓰는 동안만)
  const drafts = new Map();
  let all = [], cur = q.get('id') || '', f = 'open', msgs = [], unMsgs = null;
  const brand = '[PARTNERS]', link = new URL('../chat/', location.href).href;
  // v4.94 PC 한 화면: 상담 가능 스위치는 제목 줄 오른쪽, 대화 칸은 남은 높이를 채우고 목록·대화만 칸 안에서 스크롤
  box.classList.add('fit');
  set(box, html`${head('대표와 상담하기', '고객이 홈페이지에서 보낸 질문에 실시간으로 답합니다. 대표 계정만 볼 수 있습니다.', html`<label class="cs__live" id="cslive" title="켜면 고객 상담문의 화면에 ‘대표 지금 상담 가능’이 보입니다. 밤 9시에 자동으로 꺼집니다."><input type="checkbox" role="switch"><span><b>지금 상담 가능</b><small>고객 화면에 표시 · 밤 9시 자동 꺼짐</small></span></label>`)}
    <div class="cs fit__main"><aside class="cs__list"><div class="seg" role="group" aria-label="상담 구분" id="csf"><button type="button" data-f="open" aria-pressed="true">진행 중</button><button type="button" data-f="new">답변 대기</button><button type="button" data-f="closed">종료</button></div><ul id="csl"></ul></aside>
    <section class="cs__room" id="csr"></section></div>`);
  const F = { open: x => x.status !== 'closed', new: x => x.status !== 'closed' && x.ownerNew, closed: x => x.status === 'closed' };
  const drawList = () => {
    const rows = all.filter(F[f]);
    $$('#csf [data-f]', box).forEach(b => { const n = all.filter(F[b.dataset.f]).length; b.setAttribute('aria-pressed', b.dataset.f === f); b.textContent = `${{ open: '진행 중', new: '답변 대기', closed: '종료' }[b.dataset.f]} ${n}`; });
    set($('#csl', box), rows.length ? html`${rows.map(x => html`<li><a href="#/customers/chat?id=${x.id}" data-id="${x.id}" class="${x.id === cur ? 'is-on' : ''}" ${x.id === cur ? raw('aria-current="true"') : ''}>
      <b>${x.name}${x.ownerNew ? html`<i class="cs__new">새 글</i>` : ''}</b><time>${C.clock(x.lastAt)}</time>
      <span>${x.lastFrom === 'o' ? '나: ' : ''}${x.lastText || ''}</span>${x.topic || x.vehicleName ? html`<small>${[C.TOPICS[x.topic], x.vehicleName].filter(Boolean).join(' · ')}</small>` : ''}</a></li>`)}`
      : html`<li class="cs__none">${f === 'new' ? '답변을 기다리는 상담이 없습니다' : f === 'closed' ? '종료한 상담이 없습니다' : '진행 중인 상담이 없습니다'}</li>`);
  };
  const drawRoom = () => {
    const x = all.find(c => c.id === cur), r = $('#csr', box);
    if (!x) return set(r, empty('대화를 선택하세요', all.length ? '왼쪽 목록에서 고객을 고르면 대화가 열립니다.' : '고객이 홈페이지의 대표와 상담하기에서 질문을 보내면 여기에 바로 나타납니다.'));
    const sms = C.smsHref(x.phone, `${brand} ${x.name}님, 문의하신 내용에 답변을 남겼습니다. 확인해 주세요: ${link}`);
    if (!$('#cslog', r) || r.dataset.id !== cur) {
      r.dataset.id = cur;
      set(r, html`<header class="cs__hd"><div><h2>${x.name}</h2><p class="muted" id="csmeta"></p></div><div class="cs__btns" id="csbtn"></div></header>
        <ol class="cs__log" id="cslog"></ol>
        <form class="cs__box" id="csbox"><label class="sr" for="csmsg">답변</label><textarea id="csmsg" rows="2" maxlength="1000" placeholder="답변을 입력하세요 (Enter 보내기, Shift+Enter 줄바꿈)"></textarea><button class="btn btn--main">보내기</button></form>`);
      const fm = $('#csbox', r), ta = $('#csmsg', r);
      const id = cur; ta.value = drafts.get(id) || ''; ta.oninput = () => drafts.set(id, ta.value);
      ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); fm.requestSubmit(); } });
      fm.onsubmit = async e => {
        e.preventDefault(); const t = ta.value.trim(); if (!t) return;
        const b = $('button', fm); b.disabled = true;
        if (await act(() => C.send('owner', id, t))) { if (ta.value.trim() === t) { ta.value = ''; drafts.delete(id); } ta.focus(); }
        b.disabled = false;
      };
      watchRoom();
    }
    set($('#csmeta', r), html`${x.phone ? html`<a class="link" href="${telHref(x.phone)}">${phoneText(x.phone)}</a> · ` : '연락처 없음 · '}${[C.TOPICS[x.topic], x.vehicleName].filter(Boolean).join(' · ') || '주제 없음'} · 시작 ${C.clock(x.createdAt)}${x.status === 'closed' ? ' · 종료' : ''}`);
    set($('#csbtn', r), html`${sms ? html`<a class="btn" href="${sms}" title="이 기기의 문자 앱으로 답변 알림을 보냅니다">문자 보내기</a>` : html`<span class="muted">연락처를 남기지 않아 문자를 보낼 수 없습니다</span>`}
      <button class="btn" type="button" data-st="${x.status === 'closed' ? 'open' : 'closed'}">${x.status === 'closed' ? '다시 열기' : '상담 종료'}</button><button class="btn btn--bad" type="button" data-del>삭제</button>`);
    $('#csbox', r).hidden = x.status === 'closed';
    if (x.ownerNew && document.visibilityState === 'visible') C.seen('owner', x.id).catch(e => console.error(e));
  };
  const drawLog = () => {
    const log = $('#cslog', box); if (!log) return;
    const near = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    set(log, html`${msgs.map(m => html`<li class="cm cm--${m.from === 'o' ? 'me' : 'them'}"><p>${lines(m.text)}</p><time>${m.from === 'o' ? '대표 · ' : ''}${C.clock(m.at)}</time></li>`)}`);
    if (near || !drawLog.id || drawLog.id !== cur) log.scrollTop = log.scrollHeight; drawLog.id = cur;
  };
  async function watchRoom() {
    unMsgs?.(); msgs = []; const id = cur;
    unMsgs = await C.watchMessages('owner', id, (m, e) => { if (!alive()) return unMsgs?.(); if (e) return toast(api.errText(e), 'bad'); if (id === cur) { msgs = m; drawLog(); } });
  }
  box.addEventListener('click', async e => {
    const fb = e.target.closest('[data-f]'); if (fb) { f = fb.dataset.f; return drawList(); }
    const a = e.target.closest('#csl a[data-id]'); if (a) { e.preventDefault(); cur = a.dataset.id; history.replaceState(null, '', `#/customers/chat?id=${cur}`); drawList(); return drawRoom(); }
    const st = e.target.closest('[data-st]'); if (st) return act(() => C.setStatus(cur, st.dataset.st), st.dataset.st === 'closed' ? '상담을 종료했습니다' : '상담을 다시 열었습니다');
    if (e.target.closest('[data-del]')) {
      const x = all.find(c => c.id === cur);
      if (x && await confirmBox('상담을 삭제할까요?', `${x.name}님과의 대화가 모두 지워지며 되돌릴 수 없습니다.`, '삭제', true) && await act(() => C.remove(x.id), '삭제했습니다')) { unMsgs?.(); unMsgs = null; cur = ''; drawRoom(); }
    }
  });
  let first = true;
  const unAll = await C.watchAll((list, e) => {
    if (!alive()) { unAll?.(); unMsgs?.(); return; }
    if (e) return toast(api.errText(e), 'bad');
    const before = new Set(all.filter(x => x.ownerNew).map(x => x.id)), fresh = list.filter(x => x.ownerNew && !before.has(x.id) && x.id !== cur);
    all = list; if (!first && fresh.length) toast(`${fresh[0].name}님의 새 상담 글이 도착했습니다`, 'good');
    first = false; drawList(); drawRoom();
  });
  // 지금 상담 가능: 고객 화면의 첫 버튼과 문구가 이 스위치를 따른다
  const sw = $('#cslive input', box);
  const unLive = await C.watchLive(x => { sw.checked = C.liveOn(x); }, 'owner');
  sw.onchange = async () => { sw.disabled = true; try { await C.setLive(sw.checked); toast(sw.checked ? '고객 화면에 상담 가능으로 표시합니다' : '상담 가능 표시를 껐습니다', 'good'); } catch (e) { sw.checked = !sw.checked; toast(api.errText(e), 'bad'); } sw.disabled = false; };
  // 화면을 떠나면 실시간 연결을 끊는다
  addEventListener('hashchange', function off() { if (!alive()) { unAll?.(); unMsgs?.(); unLive?.(); removeEventListener('hashchange', off); } });
}
