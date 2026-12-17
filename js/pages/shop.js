// 제휴 매장 전용 화면(v4.29): 대표가 문자로 보낸 링크(/shop/?k=)로 연다. 로그인 없이 서버 함수 shop이 key로 이 매장 요청만 보여 준다.
// 매장은 새 예약을 '확정' 또는 '다른 시간 제안'만 한다. 결과는 회원(알림)과 업무앱(같은 요청)에 바로 반영된다
import { $, html, raw, set } from '../core/util.js';
import { SDK, getApp, emulator, demo } from '../core/firebase.js';
import { siteKeys } from '../config.js';

const root = $('#root'), key = new URLSearchParams(location.search).get('k') || '';
const WD = '일월화수목금토';
const day = d => d ? `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일 (${WD[new Date(d + 'T00:00:00Z').getUTCDay()]})` : '';
const tel = p => /^01\d{8,9}$/.test(p || '') ? p.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3') : '';
const ios = /iP(hone|ad|od)/.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushable = () => !!siteKeys.vapid && 'serviceWorker' in navigator && 'Notification' in window && 'PushManager' in window;
const ICON = { bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>', phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>' };
const ic = k => raw(`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`);

// 예시 미리보기(?demo=1): 서버 없이 화면만
const EX = { shop: { name: '예시 타이어 매장', area: '예시 지역' }, push: false, reqs: [
  { id: 'a', kind: '타이어 교체·위치 교환', car: 'Model Y Long Range', name: '김회원', phone: '01012345678', date: new Date(Date.now() + 2 * 864e5 + 9 * 36e5).toISOString().slice(0, 10), time: '14:00', note: '앞바퀴 소음이 있어요', status: 'new' },
  { id: 'b', kind: '점검·정비', car: 'Model 3 RWD', name: '이회원', phone: '01098765432', date: new Date(Date.now() + 4 * 864e5 + 9 * 36e5).toISOString().slice(0, 10), time: '11:00', note: '', status: 'booked' }] };

let call;
const fn = () => call ??= (async () => {
  const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js')]), f = m.getFunctions(a, 'asia-northeast3');
  if (emulator) m.connectFunctionsEmulator(f, '127.0.0.1', 5001);
  return m.httpsCallable(f, 'shop', { timeout: 20000 });
})().catch(e => { call = null; throw e; });
const api = async (action, a = {}) => demo ? (action === 'view' ? EX : { ok: true }) : (await (await fn())({ action, key, ...a })).data;

let data = null, open = '';
function card(r) {
  const nw = r.status === 'new', ch = r.status === 'change';
  return html`<li class="sp-r${nw ? ' is-new' : ''}">
    <div class="sp-r__t"><b>${day(r.date)} ${r.time}</b><span class="sp-tag sp-tag--${r.status}">${nw ? '확인 필요' : ch ? '시간 제안함' : r.status === 'done' ? '완료' : '확정'}</span></div>
    <p class="sp-r__w">${r.kind}${r.item ? ` · ${r.item}` : ''}</p>
    <p class="sp-r__c">${r.name} · ${r.car}</p>${r.note ? html`<p class="sp-r__n">“${r.note}”</p>` : ''}${ch && r.reply ? html`<p class="sp-r__n">제안: ${r.reply}</p>` : ''}
    <div class="sp-r__b">${tel(r.phone) ? html`<a class="sp-btn sp-btn--line" href="tel:${r.phone}">${ic('phone')}${tel(r.phone)}</a>` : ''}
      ${nw || ch ? html`<button class="sp-btn sp-btn--main" type="button" data-ok="${r.id}">예약 확정</button>` : ''}</div>
    ${nw ? open === r.id ? html`<form class="sp-alt" data-alt="${r.id}"><input name="reply" maxlength="120" placeholder="가능한 날짜·시간 (예: 금요일 오후 3시)" required><button class="sp-btn" type="submit">보내기</button></form>`
      : html`<button class="sp-link" type="button" data-open="${r.id}">이 시간은 어려워요 · 다른 시간 제안</button>` : ''}</li>`;
}
function draw(note = '') {
  const { shop, reqs, push } = data, nw = reqs.filter(r => r.status === 'new' || r.status === 'change'), ok = reqs.filter(r => r.status === 'booked' || r.status === 'done');
  set(root, html`<header class="sp-h"><p class="sp-k">PARTNERS 제휴 매장</p><h1>${shop.name}</h1>${shop.area ? html`<small>${shop.area}</small>` : ''}</header>
    ${push ? '' : html`<section class="sp-push">${ic('bell')}<div><b>새 예약 알림 받기</b><small>${ios && !standalone ? '공유 버튼 → 홈 화면에 추가 → 그 아이콘으로 열고 알림을 켜 주세요' : pushable() ? '한 번만 켜 두면 예약이 오면 휴대폰으로 알려 드려요' : '이 브라우저는 알림을 받을 수 없어요. 링크를 열어 확인해 주세요'}</small></div>${!(ios && !standalone) && pushable() ? html`<button class="sp-btn sp-btn--main" type="button" data-push>알림 켜기</button>` : ''}</section>`}
    ${note ? html`<p class="sp-toast" role="status">${note}</p>` : ''}
    <h2 class="sp-s">확인할 예약 <b>${nw.length}</b></h2>${nw.length ? html`<ul class="sp-l">${nw.map(card)}</ul>` : html`<p class="sp-msg">새 예약이 없습니다.</p>`}
    ${ok.length ? html`<h2 class="sp-s">확정된 예약 <b>${ok.length}</b></h2><ul class="sp-l">${ok.map(card)}</ul>` : ''}
    <p class="sp-foot">이 링크는 매장 전용입니다. 다른 사람에게 보내지 마세요.</p>`);
}
async function load(note) {
  try { data = await api('view'); draw(note); }
  catch (e) { console.error(e); set(root, html`<p class="sp-msg">${e?.message && /링크|매장/.test(e.message) ? e.message : '불러오지 못했습니다. 잠시 후 다시 열어 주세요.'}</p>`); }
}
async function token() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('알림을 허용해 주세요');
  const scope = new URL('../', location.href).pathname, reg = await navigator.serviceWorker.getRegistration(scope) || await navigator.serviceWorker.register(new URL('../sw.js', location.href).pathname, { scope });
  await navigator.serviceWorker.ready;
  const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-messaging.js')]);
  return m.getToken(m.getMessaging(a), { vapidKey: siteKeys.vapid, serviceWorkerRegistration: reg });
}
root.addEventListener('click', async e => {
  const t = e.target, b = t.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.open) { open = b.dataset.open; draw(); $('.sp-alt input', root)?.focus(); return; }
  if (b.hasAttribute('data-push')) {
    b.disabled = true;
    try { if (!demo) await api('token', { token: await token() }); data.push = true; draw('알림을 켰습니다. 새 예약이 오면 알려 드려요.'); }
    catch (x) { console.error(x); b.disabled = false; draw(x?.message === '알림을 허용해 주세요' ? '휴대폰 설정에서 알림을 허용해 주세요.' : '알림을 켜지 못했습니다. 다시 시도해 주세요.'); }
    return;
  }
  if (b.dataset.ok) {
    b.disabled = true; b.textContent = '확정 중…';
    try { await api('answer', { id: b.dataset.ok, ok: true }); if (demo) data.reqs.find(r => r.id === b.dataset.ok).status = 'booked'; open = ''; demo ? draw('확정했습니다. 회원에게 알림이 갑니다.') : load('확정했습니다. 회원에게 알림이 갑니다.'); }
    catch (x) { console.error(x); b.disabled = false; b.textContent = '예약 확정'; draw(x?.message || '확정하지 못했습니다.'); }
  }
});
root.addEventListener('submit', async e => {
  const f = e.target.closest('[data-alt]'); if (!f) return; e.preventDefault();
  const reply = f.reply.value.trim(), b = $('button', f); if (!reply) return; b.disabled = true;
  try { await api('answer', { id: f.dataset.alt, ok: false, reply }); if (demo) Object.assign(data.reqs.find(r => r.id === f.dataset.alt), { status: 'change', reply }); open = ''; demo ? draw('제안을 보냈습니다. PARTNERS가 회원과 다시 맞춰 드립니다.') : load('제안을 보냈습니다. PARTNERS가 회원과 다시 맞춰 드립니다.'); }
  catch (x) { console.error(x); b.disabled = false; draw(x?.message || '보내지 못했습니다.'); }
});
if (!key && !demo) set(root, html`<p class="sp-msg">PARTNERS에서 받은 매장 전용 링크로 열어 주세요.</p>`);
else load();
// 화면으로 돌아오면 새 예약을 다시 불러온다(알림을 누르고 들어온 경우 포함)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && data && !demo) load(); });
