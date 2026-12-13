// ASK PARTNERS 일반 상담(상담문의). 차량 상세 ASK와 같은 창(asksheet.sheet)·같은 답 형식(결론 → 근거 → 차량 → 고려할 점 → 출처)을 쓴다.
// 기본 질문은 실제 판매 목록으로 바로 답한다(AI 호출 없음). 자유 질문은 관리자가 ASK 자유 질문을 켰을 때만 AI(askGeneral)로,
// 꺼져 있거나 AI가 답하지 못하면 대표 상담으로 넘긴다. 차량·가격은 화면이 가진 판매 목록 값만 보여 준다(AI 글의 차량은 id로만 연결)
import { set, html, raw, num } from './util.js';
import { fullName } from './model.js';
import { sheet } from './asksheet.js';
import { normQ } from './askp.js';
import { askGeneral } from './ai.js';
import { to } from './site.js';
import { track } from './track.js';

const svg = p => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`);
const I = {
  ai: svg('<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>'),
  next: svg('<path d="m9 18 6-6-6-6"/>'),
  up: svg('<path d="M12 19V5M5 12l7-7 7 7"/>'),
};
const MODELS = ['Model 3', 'Model Y', 'Model S', 'Model X'];
const QS = [['stock', '판매 중인 차량은 어떤 게 있나요?'], ['fit', '예산에 맞는 차량을 찾고 싶어요'], ['visit', '방문·시승은 어떻게 하나요?'], ['boss', '대표에게 직접 묻고 싶어요']];
const GO = { cars: '판매 차량 보기', find: '맞춤 차량 상담', visit: '방문·시승 예약', consult: '대표에게 확인하기' };
// 질문에 모델·예산이 있으면 그 차량을 먼저 AI에 넘긴다(최대 12대, 서버가 판매 중인지 다시 확인)
const pickIds = (q, list) => {
  const m = MODELS.find(x => new RegExp(x.replace(' ', '\\s*'), 'i').test(q) || q.includes('모델 ' + x.slice(-1)) || q.includes('모델' + x.slice(-1)));
  const b = q.replace(/,/g, '').match(/(\d{3,5})\s*만/), cap = b ? +b[1] * 1.05 : 0;
  return list.filter(v => (!m || v.model === m) && (!cap || v.price <= cap)).sort((a, b2) => a.price - b2.price).slice(0, 12).map(v => v.id);
};
const stockAnswer = list => {
  if (!list.length) return { c: '지금은 판매 중인 차량이 없어요. 원하시는 차량을 대표가 찾아 드려요.', r: [], go: 'consult', src: '현재 판매 목록' };
  const r = MODELS.map(m => { const l = list.filter(v => v.model === m); if (!l.length) return ''; const p = l.map(v => v.price).filter(x => x > 0); return `${m} ${l.length}대${p.length ? ` · ${num(Math.min(...p))}${p.length > 1 && Math.max(...p) !== Math.min(...p) ? `~${num(Math.max(...p))}` : ''}만원` : ''}`; }).filter(Boolean);
  return { c: `지금 판매 중인 차량은 ${list.length}대예요.`, r, go: 'cars', src: '현재 판매 목록' };
};

export function openAsk({ home = {}, live = false, listed, consult, fit, visit }) {
  const st = { q: '', a: null, wait: false, err: '', ai: false };
  let list = null; const load = async () => list ??= (await listed()).filter(v => v.status === 'available');
  const carsOf = ids => (ids || []).map(id => list?.find(v => v.id === id)).filter(Boolean);
  const T = (page, x = {}) => track('ask', { page, ...x });
  const form = ph => html`<form class="ak__f" data-askf><input name="q" maxlength="200" placeholder="${ph}" aria-label="질문 입력" enterkeyhint="send" autocomplete="off"><button type="submit" aria-label="질문 보내기">${I.up}</button></form>`;
  const paint = b => {
    if (!st.q) return set(b, html`<div class="aa ak">
      <p class="ak__sub">테슬라 구매부터 차량 관리까지 물어보세요.</p>
      <ul class="ak__l">${QS.map(([k, q]) => html`<li><button type="button" data-gq="${k}">${I.ai}<span>${q}</span>${I.next}</button></li>`)}</ul>
      ${form(live ? '궁금한 내용을 직접 질문하세요' : '대표에게 직접 질문하세요')}
      <p class="ak__by">${live ? 'AI 답변은 판매 중인 차량 정보로만 답해요. 대표 답변은 문자·전화로 드려요.' : '직접 쓴 질문은 대표가 문자·전화로 답해 드려요.'}</p></div>`);
    const a = st.a, cars = carsOf(a?.ids);
    set(b, html`<div class="aa"><button type="button" class="aa__home" data-akhome>${I.ai}질문 목록</button>
      <p class="aa__q">${st.q}</p>
      ${st.wait ? html`<p class="aa__ld" role="status">답변을 준비하고 있어요</p>` : a ? html`
        <p class="aa__tag${st.ai ? ' is-ai' : ''}">${st.ai ? 'AI 답변' : 'PARTNERS 판매 정보'}</p>
        <p class="aa__c">${a.c}</p>${a.r?.length ? html`<ul class="aa__r">${a.r.map(x => html`<li>${x}</li>`)}</ul>` : ''}
        ${cars.length ? html`<ul class="aa__cars">${cars.map(x => html`<li><a href="${to(`car/?id=${x.id}`)}"><b>${fullName(x)}</b><small>${[x.year && `${x.year}년식`, x.km != null && `${num(x.km)}km`].filter(Boolean).join(' · ')}</small><em>${num(x.price)}만원</em></a></li>`)}</ul>` : ''}
        ${a.w?.length ? html`<div class="aa__w"><p>구매 시 고려할 점</p><ul>${a.w.map(x => html`<li>${x}</li>`)}</ul></div>` : ''}
        ${a.src ? html`<p class="sx__fine">출처: ${a.src}</p>` : ''}
        ${GO[a.go] && a.go !== 'consult' ? html`<button type="button" class="aa__go" data-ggo="${a.go}">${GO[a.go]}</button>` : ''}
        ${st.ai ? html`<p class="sx__fine">AI가 판매 중인 차량 정보로 답했어요. 정확한 내용은 대표가 확인해 드려요.</p>` : ''}
        <button type="button" class="aa__go${GO[a.go] && a.go !== 'consult' ? ' aa__go--sub' : ''}" data-ggo="consult">대표에게 확인하기</button>`
      : html`<p class="aa__c">${st.err || '지금은 답하기 어려워요.'}</p><button type="button" class="aa__go" data-ggo="consult">대표에게 질문 보내기</button>`}
      ${live && !st.wait ? form('이어서 질문하기') : ''}</div>`);
  };
  const s = sheet('ASK PARTNERS', paint, async (e, { redraw, close }) => {
    const g = e.target.closest('[data-gq]'); if (g) return preset(g.dataset.gq, close);
    if (e.target.closest('[data-akhome]')) { Object.assign(st, { q: '', a: null, err: '', ai: false }); redraw(); return; }
    const go = e.target.closest('[data-ggo]'); if (!go) return; const k = go.dataset.ggo; T(`ask:go-${k}`);
    if (k === 'cars') return location.assign(to('cars/'));
    close(); if (k === 'consult') consult(st.q); else if (k === 'find') fit(); else if (k === 'visit') visit();
  });
  s.d.classList.add('wsh--askg');
  s.d.addEventListener('submit', e => { if (!e.target.matches('[data-askf]')) return; e.preventDefault(); const q = normQ(e.target.q.value); if (q.length >= 2) { e.target.q.blur(); free(q); } });
  async function preset(k, close) {
    T(`ask:q-${k}`);
    if (k === 'fit') { close(); return fit(); }
    if (k === 'visit') { close(); return visit(); }
    if (k === 'boss') { close(); return consult(''); }
    Object.assign(st, { q: QS.find(x => x[0] === k)[1], a: null, err: '', ai: false, wait: true }); s.redraw();
    const l = await load().catch(() => null); st.wait = false;
    if (!l) st.err = '판매 목록을 불러오지 못했어요. 대표가 직접 안내해 드려요.'; else st.a = stockAnswer(l);
    s.redraw();
  }
  async function free(q) {
    T('ask:custom');
    // 자유 질문이 꺼져 있으면 대표에게 바로 보낸다(AI 호출 없음)
    if (!live) { s.close(); return consult(q); }
    Object.assign(st, { q, a: null, err: '', ai: false, wait: true }); s.redraw();
    const l = await load().catch(() => []);
    const r = await askGeneral(q, pickIds(q, l)).catch(() => null); st.wait = false;
    if (r) { st.a = r; st.ai = true; T('ask:answer'); } else st.err = '지금은 AI가 답하기 어려워요. 대표가 직접 답해 드릴게요.';
    s.redraw();
  }
  return s;
}
