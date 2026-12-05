// 상담 양식을 순서가 있는 단계로 나눈다. 지금 단계만 켜 두고, 다음 단계는 앞 단계의 필수 항목을 채우면 켜진다.
// 양식의 입력칸을 그대로 옮겨 담으므로 어떤 종류의 양식에도 쓸 수 있다.
import { $, $$, html, set, raw } from './util.js';

const TICK = raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>');
const FIRST = { sell: '차량 정보', visit: '방문 일정', want: '원하는 차량', buy: '문의 유형', intent: '도움이 필요한 내용' };
const HIDDEN = { visitDate: '날짜', visitTime: '시간' };
const PHONE = /^0\d{8,11}$/;
const eul = s => { const c = s.charCodeAt(s.length - 1) - 0xac00; return c >= 0 && c < 11172 ? (c % 28 ? '을' : '를') : '을(를)'; };

export function leadSteps(f, type) {
  const grid = $('.lead__grid', f), kids = [...grid.children], consent = $('.consent', f), err = $('.lead__err', f), go = $('.lead__go', f);
  const has = (el, ...n) => n.some(x => el.name === x || el.querySelector(`[name="${x}"]`));
  const contact = kids.filter(k => has(k, 'name', 'phone', 'message')), pics = kids.filter(k => has(k, 'photos')), rest = kids.filter(k => !contact.includes(k) && !pics.includes(k));
  // 일반 상담은 이름·연락처가 먼저다. 고르지 않아도 되는 문의 유형은 연락처 아래로 옮겨 한 단계로 줄인다
  const merge = type === 'buy', msg = contact.filter(k => has(k, 'message'));
  const steps = [
    !merge && rest.some(k => k.type !== 'hidden') && { title: FIRST[type] || '문의 내용', nodes: rest, cls: 'lead__grid' },
    pics.length && { title: '차량 사진', nodes: pics, cls: 'lead__grid', optional: true },
    { title: '연락처', nodes: merge ? [...contact.filter(k => !msg.includes(k)), ...rest, ...msg] : contact, cls: 'lead__grid' },
    { title: '동의', nodes: [consent], cls: '' },
  ].filter(Boolean);

  /* 화면 만들기 */
  const bar = document.createElement('ol'); bar.className = 'lsbar'; bar.setAttribute('aria-label', '작성 순서');
  grid.before(bar);
  steps.forEach((s, i) => {
    s.el = document.createElement('section'); s.el.className = 'ls'; s.el.setAttribute('aria-label', `${i + 1}단계 ${s.title}`);
    set(s.el, html`<h3 class="ls__h"><i aria-hidden="true"></i><span>${s.title}</span><em></em></h3><div class="ls__b ${s.cls}"></div>`);
    s.body = $('.ls__b', s.el); s.body.append(...s.nodes); bar.parentNode.insertBefore(s.el, grid);
  });
  grid.remove();
  const left = document.createElement('div'); left.className = 'ls__left'; err.before(left);

  /* 필수 항목 */
  const fields = s => $$('input,select,textarea', s.body).filter(x => (x.required || x.type === 'hidden' && HIDDEN[x.name]) && x.name !== 'website');
  const label = x => x.name === 'consent' ? '개인정보 동의' : x.type === 'hidden' ? HIDDEN[x.name] : (x.closest('.fld')?.querySelector('span')?.firstChild?.textContent || '').trim().replace(/\(.*\)/, '');
  const blank = x => x.type === 'checkbox' ? !x.checked : !x.value.trim();
  const why = x => {
    if (blank(x)) return x.name === 'consent' ? '개인정보 수집·이용 동의가 필요합니다.' : `${label(x)}${eul(label(x))} ${x.tagName === 'SELECT' || x.type === 'hidden' || x.type === 'date' ? '선택' : '입력'}해 주세요.`;
    if (x.name === 'phone' && !PHONE.test(x.value.replace(/\D/g, ''))) return '연락처를 확인해 주세요.';
    if (x.type === 'date' && x.min && x.value < x.min) return '내일 이후 날짜를 선택해 주세요.';
    return '';
  };
  const missing = s => fields(s).filter(why);
  const focusOf = x => x.type !== 'hidden' ? x : $(x.name === 'visitDate' ? '#bdays button' : '#btimes button', f) || $('#bdays button', f) || x;
  let tried = false, sig = '';
  const message = (x, m) => {
    const box = x.closest('.fld,.consent') || (x.type === 'hidden' ? $(x.name === 'visitDate' ? '#bdays' : '#btimes', f)?.closest('.fld') : null); if (!box) return;
    box.classList.toggle('is-miss', !!m); let s = $('.fld__m', box);
    if (!m) { s?.remove(); x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); return; }
    if (!s) { s = document.createElement('small'); s.className = 'fld__m'; s.id = `m-${x.name}`; box.append(s); }
    if (s.textContent !== m) s.textContent = m;
    x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', s.id);
  };
  function update() {
    const miss = steps.map(missing), a = document.activeElement;
    let open = true;
    steps.forEach((s, i) => {
      // 한 번 켜진 단계는 다시 끄지 않는다
      s.reached ||= open; if (miss[i].length) open = false;
      const n = miss[i].length, touched = s.optional ? $$('.pics button', s.body).length : true;
      s.state = !s.reached ? 'todo' : n || !touched ? 'now' : 'done';
      s.el.className = `ls is-${s.state}`; s.body.inert = !s.reached;
      set($('i', s.el), s.state === 'done' ? TICK : i + 1);
      $('em', s.el).textContent = !s.reached ? `${steps.findIndex((_, j) => miss[j].length) + 1}단계를 마치면 열립니다` : s.optional ? '선택' : n ? `필수 ${n}개 남음` : '완료';
    });
    // 필수 단계가 남아 있으면 그곳이 지금 차례다
    const cur = steps.findIndex((s, i) => miss[i].length);
    const barSig = steps.map(s => s.state).join() + cur;
    if (bar.dataset.sig !== barSig) { bar.dataset.sig = barSig; set(bar, html`${steps.map((s, i) => html`<li class="is-${s.state}" ${i === cur ? raw('aria-current="step"') : ''}><i aria-hidden="true">${s.state === 'done' ? TICK : i + 1}</i><span>${s.title}${s.optional ? ' (선택)' : ''}</span></li>`)}`); }
    const all = miss.flat(), now = all.find(x => focusOf(x) === a) || all[0];
    $$('.fld.is-now', f).forEach(x => x !== now?.closest('.fld') && x.classList.remove('is-now')); now?.closest('.fld')?.classList.add('is-now');
    steps.forEach(s => fields(s).forEach(x => message(x, tried ? why(x) : x.name === 'phone' && x.value.trim() && x !== a ? why(x) : '')));
    const k = all.map(x => x.name).join();
    if (sig !== k || !left.childNodes.length) { sig = k; left.className = `ls__left ${all.length ? '' : 'is-ready'}`; set(left, all.length ? html`<span>남은 필수 항목</span>${all.map(x => html`<button type="button" data-miss="${x.name}">${label(x)}</button>`)}` : html`<span>필수 항목을 모두 입력했습니다. 아래 버튼을 눌러 보내 주세요.</span>`); }
    go.classList.toggle('is-wait', all.length > 0);
    if (tried && !all.length) err.textContent = '';
    return all;
  }
  // 잠긴 단계의 항목을 고르면 먼저 채울 칸으로 안내한다
  const jump = x => { const s = steps.find(y => y.body.contains(x)), t = s && !s.reached ? steps.flatMap(missing)[0] : x, el = focusOf(t || x); el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' }); el.focus({ preventScroll: true }); };
  left.addEventListener('click', e => { const b = e.target.closest('[data-miss]'); if (b) jump(f.elements[b.dataset.miss]); });
  steps.forEach(s => s.el.addEventListener('click', () => { if (!s.reached) { const x = steps.flatMap(missing)[0]; if (x) { message(x, why(x)); jump(x); } } }));
  for (const n of ['input', 'change', 'focusin', 'focusout']) f.addEventListener(n, () => setTimeout(() => f.isConnected && update()));
  // 날짜 단추처럼 숨은 값을 바꾸는 입력과 사진 추가도 반영한다
  f.addEventListener('click', () => setTimeout(() => f.isConnected && update()));
  if (pics.length) new MutationObserver(() => update()).observe($('.pics', f), { childList: true });
  // 보내기: 빠진 항목을 모두 표시하고 첫 항목으로 이동한다. 빠진 것이 없을 때만 원래 접수 절차로 넘긴다
  f.addEventListener('submit', e => {
    tried = true; const all = update(); if (!all.length) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const empty = all.filter(blank);
    err.textContent = all.length === 1 || !empty.length ? (empty.length && all[0].name !== 'consent' ? `필수 항목을 입력해 주세요: ${label(all[0])}` : why(all[0])) : `필수 항목을 입력해 주세요: ${all.map(label).join(', ')}`;
    jump(all[0]);
  }, true);
  update(); setTimeout(() => f.isConnected && update()); // 미리 채운 값과 예약 단추까지 반영
}
