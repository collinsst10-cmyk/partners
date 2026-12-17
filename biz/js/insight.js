// 대표의 생각: 소개글을 쓰기 전에 대표가 4단계로 답한다(고르는 것 3개 + 직접 쓰는 메모 1개).
// 한 번에 한 질문만 펼치고, 고르면 접히며 다음 질문이 열린다. 답은 차량 정보와 따로(비공개 문서) 저장한다
// AI는 차량 사실 + 이 답으로 초안 4종을 만들고, 대표가 미리보기에서 고쳐 '반영'을 눌러야 입력칸에 들어간다(자동 게시 없음)
import { $, $$, html, set, toast } from '../../js/core/util.js';
import { sheet, ic, ask } from './ui.js';

const ETC = '기타';
// [대분류, 아이콘, 세부 선택지, 대표의 진심 도움말]
export const CATS = [
  ['가격', 'coin', ['신차 대신 고려할 만한 가격', '가격 대비 좋은 관리 상태', '가격 대비 좋은 사양', '부담 없이 테슬라에 입문하기 좋은 가격'], '이 가격에 매입하면서 어떤 생각이 들었나요?'],
  ['관리 상태', 'check', ['연식 대비 좋은 컨디션', '주행거리 대비 적은 사용감', '인상적인 실내 상태', '인상적인 외관 상태', '세심하게 관리한 흔적'], '처음 차량을 직접 봤을 때 어떤 느낌이었나요?'],
  ['주행거리', 'trend', ['연식 대비 짧은 주행거리', '주행거리만 보고 판단하기 아까운 차량'], '주행거리 숫자로는 알 수 없는 매력이 있나요?'],
  ['디자인', 'spark', ['사진보다 매력적인 실물', '외장·실내 색상 조합', '질리지 않는 디자인'], '실제로 봤을 때 어떤 부분이 마음에 들었나요?'],
  ['옵션·사양', 'tune', ['실용적인 옵션 구성', '선호도 높은 사양', '추가 작업 부담이 적은 구성'], '고객이 실제로 만족할 만한 기능은 무엇인가요?'],
  ['희소성', 'search', ['구하기 어려운 색상', '흔하지 않은 옵션 조합', '찾기 어려운 매물 조건'], '평소 매입하는 차량과 어떤 점이 달랐나요?'],
  ['주행 경험', 'carf', ['만족스러운 주행감', '정숙성', '운전하는 재미', '편안한 승차감'], '직접 운전하면서 어떤 점이 인상적이었나요?'],
  ['안심 구매', 'doc', ['명확한 관리 이력', '남아 있는 제조사 보증', '자신 있게 설명할 수 있는 차량 상태'], '고객에게 자신 있게 추천하는 이유는 무엇인가요?'],
  ['종합 만족도', 'pct', ['가격과 상태의 균형', '실용성과 경제성의 균형', '전체적으로 좋은 상품성'], '이 차량을 선택하게 된 결정적인 순간은 무엇인가요?'],
  [ETC, 'edit', [], '이 차량에 대해 고객에게 꼭 하고 싶은 말이 있나요?'],
];
export const CUSTOMERS = ['첫 테슬라 구매', '첫 전기차 구매', '신차 구매 고민', '내연기관 차량에서 전환', '출퇴근', '패밀리카', '세컨드카', '장거리 운행', '여행·캠핑·레저', '가성비 중시', '디자인·감성 중시', '주행 성능 중시', '첨단 기술 선호', '기존 테슬라 업그레이드', '장기간 소유'];
export const VALUES = ['테슬라를 소유하는 설렘', '현명한 소비의 만족감', '달라지는 출퇴근 일상', '가족과 함께하는 여유', '운전하는 즐거움', '새로운 기술을 경험하는 즐거움', '디자인과 감성 만족', '관리 잘된 차량을 구매한다는 안심', '여행과 여가의 즐거움', '일상 속 실용성과 편리함', '오래 함께할 차량에 대한 만족감'];
export const newInsight = () => ({ appealCategory: '', appealReason: '', targetCustomer: '', ownershipValue: null, sincereMessage: '', updatedAt: '' });
const TITLES = ['핵심 추천 이유', '추천 고객', '구매 후 만족감', '대표의 진심'];
const opt = (list, cur) => list.map(x => html`<button type="button" class="ins__o ${x.length > 10 ? 'is-wide' : ''}" data-v="${x}" aria-pressed="${x === cur}">${x === cur ? ic('check') : ''}${x}</button>`);
const etc = (on, cur, ph) => html`<button type="button" class="ins__o" data-etc aria-pressed="${on}">${on ? ic('check') : ''}${ETC}</button>${on ? html`<div class="ins__etc"><input type="text" maxlength="40" value="${cur}" placeholder="${ph}" data-etcin><button type="button" class="btn btn--main" data-etcok>확인</button></div>` : ''}`;

// st: { I(대표 의견), C(AI 초안 또는 null), open(펼친 단계 1~4, 0은 모두 접힘), skip3, skip4, etc: {1,2,3}, busy }
export function mount(box, st, { aiOk, payload, onChange, onApply, current, vid }) {
  const I = st.I; st.etc ||= {};
  const done = n => n === 1 ? !!(I.appealCategory && I.appealReason) : n === 2 ? !!I.targetCustomer : n === 3 ? I.ownershipValue != null || !!st.skip3 : !!I.sincereMessage.trim() || !!st.skip4;
  const sum = n => n === 1 ? I.appealReason : n === 2 ? I.targetCustomer : n === 3 ? I.ownershipValue || '건너뜀' : I.sincereMessage.trim() || '건너뜀';
  if (st.open == null) st.open = [1, 2, 3, 4].find(n => !done(n)) || 0;
  const body = n => {
    if (n === 1) { const c = CATS.find(x => x[0] === I.appealCategory);
      return html`<div class="ins__cats">${CATS.map(([k, i]) => html`<button type="button" class="ins__c" data-cat="${k}" aria-pressed="${k === I.appealCategory}">${ic(i)}<span>${k}</span></button>`)}</div>
        ${!c ? '' : c[0] === ETC ? html`<div class="ins__etc"><input type="text" maxlength="40" value="${I.appealReason}" placeholder="이 차를 권하는 이유" data-etcin><button type="button" class="btn btn--main" data-etcok>확인</button></div>` : html`<div class="ins__os">${opt(c[2], I.appealReason)}</div>`}`; }
    if (n === 2) { const on = st.etc[2] || (!!I.targetCustomer && !CUSTOMERS.includes(I.targetCustomer)); return html`<div class="ins__os">${opt(CUSTOMERS, I.targetCustomer)}${etc(on, on ? I.targetCustomer : '', '어떤 고객인가요')}</div>`; }
    if (n === 3) { const on = st.etc[3] || (!!I.ownershipValue && !VALUES.includes(I.ownershipValue)); return html`<div class="ins__os">${opt(VALUES, I.ownershipValue)}${etc(on, on ? I.ownershipValue : '', '어떤 만족인가요')}</div><button type="button" class="ins__skip" data-skip>건너뛰기</button>`; }
    return html`<textarea class="ins__tx" maxlength="600" rows="4" placeholder="${(CATS.find(x => x[0] === I.appealCategory) || CATS[9])[3]}" data-msg>${I.sincereMessage}</textarea>
      <div class="ins__row"><button type="button" class="ins__skip" data-skip>건너뛰기</button><button type="button" class="btn btn--main" data-msgok>완료</button></div>`;
  };
  set(box, html`<div class="ins">
      <div class="ins__hd"><b>대표의 생각</b><span id="insN"></span></div><div class="ins__bar"><i></i></div>
      ${[1, 2, 3, 4].map(n => html`<section class="ins__s" data-s="${n}"><button type="button" class="ins__t" data-open="${n}"><i class="ins__m">${ic('check')}</i><span><b>${String(n).padStart(2, '0')}. ${TITLES[n - 1]}${n > 2 ? html` <small>선택</small>` : ''}</b><em></em></span></button><div class="ins__b"><div class="ins__in"></div></div></section>`)}
    </div>
    <div class="ins__go">${st.C ? html`<button type="button" class="btn" id="insView">만든 소개글 보기</button>` : ''}<button type="button" class="btn btn--ai" id="insGo"><svg class="ai__ic" viewBox="0 0 24 24" aria-hidden="true"><path fill="#5B5BE6" d="M10 3l1.9 5.1L17 10l-5.1 1.9L10 17l-1.9-5.1L3 10l5.1-1.9zM18.5 14l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z"/></svg>AI 매물 소개글 생성</button></div>`);
  const sec = n => $(`[data-s="${n}"]`, box), go = $('#insGo', box);
  const fill = n => set($('.ins__in', sec(n)), body(n));
  const paint = () => {
    const k = [1, 2, 3, 4].filter(done).length;
    $('#insN', box).textContent = `${k}/4`; $('.ins__bar i', box).style.width = `${k * 25}%`;
    for (const n of [1, 2, 3, 4]) { const s = sec(n); s.classList.toggle('is-open', st.open === n); s.classList.toggle('is-done', done(n)); $('em', s).textContent = done(n) && st.open !== n ? sum(n) : ''; }
    go.disabled = !aiOk || !done(1) || !done(2) || !!st.busy;
  };
  const save = () => { I.updatedAt = new Date().toISOString(); onChange(); };
  // 고르면 접고 다음 질문을 연다. 열린 질문이 화면 안에 오도록 부드럽게 옮긴다
  const open = n => { st.open = n; if (n) fill(n); paint(); if (n) setTimeout(() => sec(n)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 260); };
  const next = n => { save(); open(n < 4 ? n + 1 : 0); };
  [1, 2, 3, 4].forEach(fill); paint();
  box.onclick = async e => {
    const t = e.target.closest('button'); if (!t || !box.contains(t)) return;
    const n = +t.closest('[data-s]')?.dataset.s || 0;
    if (t.dataset.open) return open(st.open === +t.dataset.open ? 0 : +t.dataset.open);
    if (t.dataset.cat) { if (I.appealCategory !== t.dataset.cat) { I.appealCategory = t.dataset.cat; I.appealReason = ''; } fill(1); paint(); onChange(); if (t.dataset.cat === ETC) $('[data-etcin]', sec(1))?.focus(); return; }
    if (t.dataset.v != null) { if (n === 1) I.appealReason = t.dataset.v; else if (n === 2) { I.targetCustomer = t.dataset.v; st.etc[2] = false; } else { I.ownershipValue = t.dataset.v; st.etc[3] = false; st.skip3 = false; } return next(n); }
    if ('etc' in t.dataset) { st.etc[n] = true; if (n === 2 && CUSTOMERS.includes(I.targetCustomer)) I.targetCustomer = ''; if (n === 3 && VALUES.includes(I.ownershipValue)) I.ownershipValue = null; fill(n); paint(); return $('[data-etcin]', sec(n))?.focus(); }
    if ('etcok' in t.dataset) { const v = $('[data-etcin]', sec(n)).value.trim(); if (!v) return toast('내용을 적어 주세요', 'bad'); if (n === 1) I.appealReason = v; else if (n === 2) I.targetCustomer = v; else { I.ownershipValue = v; st.skip3 = false; } return next(n); }
    if ('skip' in t.dataset) { if (n === 3) { I.ownershipValue = null; st.skip3 = true; st.etc[3] = false; } else { I.sincereMessage = ''; st.skip4 = true; } return next(n); }
    if ('msgok' in t.dataset) { st.skip4 = !I.sincereMessage.trim(); return next(4); }
    if (t.id === 'insView') return preview();
    if (t.id === 'insGo') { if (await generate()) { if (!$('#insView', box)) go.insertAdjacentHTML('beforebegin', '<button type="button" class="btn" id="insView">만든 소개글 보기</button>'); preview(); } return; }
  };
  box.oninput = e => { if ('msg' in e.target.dataset) { I.sincereMessage = e.target.value; st.skip4 = false; onChange(); paint(); } };
  // 키보드가 올라와도 입력칸이 가려지지 않게
  box.addEventListener('focusin', e => { if (e.target.matches('textarea,input')) setTimeout(() => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300); });

  async function generate(btn = go) {
    if (st.busy) return; st.busy = true; paint(); const t0 = btn.innerHTML; btn.disabled = true; btn.textContent = 'AI가 쓰는 중…';
    try {
      const { call } = await import('../../admin/js/ai-service.js');
      const r = (await call('run', { ...(vid ? { vid } : {}), task: 'story', data: { ...payload(), insight: { category: I.appealCategory, reason: I.appealReason, customer: I.targetCustomer, value: I.ownershipValue || '', message: I.sincereMessage.trim() } } })).text;
      if (!r?.story) throw new Error('AI가 소개글을 만들지 못했습니다');
      st.C = { card: r.card, main: r.main || '', points: r.points || [], story: r.story, at: new Date().toISOString() }; onChange(); return true;
    } catch (err) { toast(`${err.message || 'AI 소개글을 만들지 못했습니다'}. 입력한 내용은 그대로 있습니다`, 'bad'); return false; }
    finally { st.busy = false; btn.innerHTML = t0; btn.disabled = false; paint(); }
  }
  // 미리보기: 고치고, 다시 만들고, 반영한다. 반영 전에는 입력칸·고객 화면이 바뀌지 않는다
  function preview() {
    const C = st.C; if (!C) return;
    const d = sheet(html`<div class="cp"><h2>AI 소개글 미리보기</h2>
      <label class="f"><span>목록 카드 한 줄</span><input data-k="card" maxlength="60" value="${C.card}"></label>
      <label class="f"><span>상세 화면 첫 줄</span><input data-k="main" maxlength="90" value="${C.main}"></label>
      <div class="f"><span>핵심 구매 포인트</span>${[0, 1, 2].map(i => html`<input data-p="${i}" maxlength="60" value="${C.points[i] || ''}" class="cp__p">`)}</div>
      <label class="f"><span>대표의 이야기</span><textarea data-k="story" rows="7" maxlength="700">${C.story}</textarea></label>
      <div class="sheet__btns"><button class="btn" type="button" id="cpRe">다시 생성</button><button class="btn btn--main" type="button" id="cpOk">소개글에 반영</button></div></div>`);
    const read = () => { for (const el of $$('[data-k]', d)) C[el.dataset.k] = el.value.trim(); C.points = $$('[data-p]', d).map(el => el.value.trim()).filter(Boolean); onChange(); };
    d.addEventListener('input', read);
    $('#cpRe', d).onclick = async e => { if (await generate(e.currentTarget)) { d.close(); preview(); } };
    $('#cpOk', d).onclick = async () => {
      read(); if (!C.card || !C.story) return toast('카드 한 줄과 대표의 이야기는 비울 수 없습니다', 'bad');
      const out = toFields(C), now = current();
      if ((now.intro && now.intro !== out.intro || now.dealerNote && now.dealerNote !== out.dealerNote) && !await ask('소개글 바꾸기', '지금 적힌 소개글을 이 내용으로 바꿀까요?', '바꾸기')) return;
      onApply(out); d.close(); toast('소개글에 넣었습니다. 저장해야 반영됩니다');
    };
  }
}
// AI 초안 → 기존 고객 화면 칸. 대표 한마디: 첫 줄(목록 카드) + 이야기, 차량 소개: 첫 줄 + 구매 포인트
export const toFields = C => ({ dealerNote: [C.card, C.story].filter(Boolean).join('\n'), intro: [C.main, ...(C.points || []).map(p => `· ${p}`)].filter(Boolean).join('\n') });
