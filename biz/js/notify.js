// 운영관리 > 알림: ① 이 휴대폰에 새 문의·상담 푸시(앱을 닫아도) ② 고객 입고·가격 인하 문자·알림톡(대표만, 솔라피)
// 푸시 토큰은 pushTokens(내 기기만), 발송은 서버 함수(notifyLead·notifyConsult). 문자 키는 서버(Secret Manager)에만 등록한다
import { html, raw, set, $, toast } from '../../js/core/util.js';
import { SDK, getApp, fs, emulator, demo } from '../../js/core/firebase.js';
import { siteKeys } from '../../js/config.js';
import * as api from '../../admin/js/api.js';
import { read, write } from '../../admin/js/suite.js';
import { bar, ic, busy } from './ui.js';

const back = '#/ops', KEY = 'biz-push';
const ios = /iP(hone|ad|od)/.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const pushOn = () => { try { return !!localStorage.getItem(KEY) && Notification.permission === 'granted'; } catch { return false; } };
const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40);

async function messaging() {
  const m = await import(SDK + 'firebase-messaging.js');
  if (!(await m.isSupported())) throw new Error(ios && !standalone ? '홈 화면에 설치한 앱에서만 알림을 받을 수 있어요(iPhone)' : '이 브라우저는 알림을 지원하지 않습니다');
  return [m, m.getMessaging(await getApp())];
}
async function enable() {
  if (!siteKeys.vapid) throw new Error('알림 설정이 아직 연결되지 않았습니다(개발자 확인 필요)');
  if (await Notification.requestPermission() !== 'granted') throw new Error('휴대폰 설정에서 이 앱의 알림을 허용해 주세요');
  const reg = await navigator.serviceWorker.getRegistration('./') || await navigator.serviceWorker.register('sw.js');
  await navigator.serviceWorker.ready;
  const [m, msg] = await messaging();
  const token = await m.getToken(msg, { vapidKey: siteKeys.vapid, serviceWorkerRegistration: reg });
  const id = await sha(token), f = await fs();
  await f.setDoc(f.doc(f.db, 'pushTokens', id), { uid: api.currentUser().uid, token, ua: navigator.userAgent.slice(0, 120), at: f.serverTimestamp() }, { merge: true });
  localStorage.setItem(KEY, id);
}
async function disable() {
  const id = localStorage.getItem(KEY); localStorage.removeItem(KEY);
  try { const [m, msg] = await messaging(); await m.deleteToken(msg); } catch {}
  if (id) { const f = await fs(); await f.deleteDoc(f.doc(f.db, 'pushTokens', id)).catch(() => {}); }
}

// 알림 종류(서버 functions/lib/notify.js PUSH_KINDS와 같다). 기기마다 끌 수 있다(pushTokens.off)
const KINDS = [['consult', '대표 상담·관심차량 문의', '고객이 보낸 질문과 이어진 메시지'], ['visit', '방문 예약', '예약 신청'], ['buy', '구매 상담·희망 매물', '상담 신청서'], ['sell', '내 차 판매', '매입 견적 신청']];
async function myOff() {
  const id = localStorage.getItem(KEY); if (!id) return [];
  const f = await fs(), d = await f.getDoc(f.doc(f.db, 'pushTokens', id)); return d.exists() ? d.data().off || [] : [];
}
async function setOff(off) {
  const f = await fs(); await f.updateDoc(f.doc(f.db, 'pushTokens', localStorage.getItem(KEY)), { off, at: f.serverTimestamp() });
}

export async function push(box, me, alive) {
  let off = pushOn() ? await myOff().catch(() => []) : [];
  if (!alive()) return;
  const owner = !!api.currentUser()?.owner;
  const sw = (id, label, sub, on, attr = '') => html`<li><label class="ops-sw"><span>${label}<small>${sub}</small></span><span class="sw ops-sw__in"><input type="checkbox" id="${id}" ${attr ? raw(attr) : ''} ${on ? raw('checked') : ''} aria-label="${label}"></span></label></li>`;
  const draw = () => set(box, html`${bar('휴대폰 알림', { back })}<section class="pad ops">
    <p class="muted small">고객 문의가 들어오면 앱을 닫아 두어도, 잠금 화면에서도 이 휴대폰에 알림이 옵니다. 고객 이름과 연락처는 알림에 보이지 않습니다.</p>
    <ul class="dh-list"><li><label class="ops-sw">${ic('bell')}<span>이 휴대폰에서 받기<small>${pushOn() ? '켜짐' : '꺼짐'}</small></span><span class="sw ops-sw__in"><input type="checkbox" id="pon" ${pushOn() ? raw('checked') : ''} aria-label="이 휴대폰에서 받기"></span></label></li></ul>
    ${pushOn() ? html`<h2 class="ops-h">받을 알림</h2><ul class="dh-list">${KINDS.filter(([k]) => owner || k !== 'consult').map(([k, l, d]) => sw(`pk-${k}`, l, d, !off.includes(k), `data-pk="${k}"`))}</ul>` : ''}
    ${ios && !standalone ? html`<p class="note small">iPhone은 Safari 공유 버튼 › '홈 화면에 추가'로 설치한 앱을 열어서 켜야 합니다(iOS 16.4 이상).</p>` : ''}
    <p class="muted small ops-foot">잠금 화면에 안 보이면 휴대폰 설정 › 알림 › ${ios ? 'PARTNERS 앱' : 'Chrome(또는 PARTNERS 앱)'}에서 '잠금 화면' 표시를 켜 주세요. 휴대폰마다 따로 켭니다.${owner ? '' : ' 대표 상담 알림은 대표 계정에만 갑니다.'}</p></section>`);
  draw();
  box.addEventListener('change', async e => {
    const k = e.target.dataset.pk;
    if (k) {
      const prev = off; off = e.target.checked ? off.filter(x => x !== k) : [...new Set([...off, k])];
      try { await setOff(off); } catch (err) { off = prev; toast(api.errText(err), 'bad'); }
      if (alive()) draw(); return;
    }
    if (e.target.id !== 'pon') return;
    const on = e.target.checked; e.target.disabled = true;
    try { await (on ? enable() : disable()); off = on ? await myOff().catch(() => []) : []; toast(on ? '알림을 켰습니다' : '알림을 껐습니다'); }
    catch (err) { toast(err.message || api.errText(err), 'bad'); }
    if (alive()) draw();
  });
}

/* ---------- 고객 문자·알림톡(대표만) ---------- */
let fnP;
const call = async (action, args = {}) => {
  if (demo && action === 'status') return { hasKey: true }; // 예시 미리보기: 키가 등록된 모습
  fnP ??= (async () => { const [app, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js')]); const f = m.getFunctions(app, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(f, '127.0.0.1', 5001); return m.httpsCallable(f, 'notifyAdmin', { timeout: 30000 }); })().catch(e => { fnP = null; throw e; });
  try { return (await (await fnP)({ action, ...args })).data; } catch (e) { throw new Error(e?.code === 'functions/internal' || !e?.message ? '알림 서버에서 처리하지 못했습니다' : e.message); }
};
const ST = { sent: ['발송', 'accent-ink'], skipped: ['안 보냄', 'gray'], failed: ['실패', 'red'] }, KIND = { stock: '입고', price: '가격 인하', test: '시험' };
async function logs() {
  const f = await fs(), q = await f.getDocs(f.query(f.collection(f.db, 'notifyLogs'), f.orderBy('at', 'desc'), f.limit(20)));
  return q.docs.map(d => d.data());
}
export async function notify(box, me, alive) {
  if (!api.currentUser()?.owner) return set(box, html`${bar('고객 문자·알림톡', { back })}<section class="pad ops"><p class="muted">발송 비용이 드는 설정이라 대표 계정만 바꿀 수 있습니다.</p></section>`);
  const [C0, st, L] = await Promise.all([read('appSettings', 'notify').catch(() => null), call('status').catch(e => ({ err: e.message })), logs().catch(() => [])]);
  if (!alive()) return;
  const C = C0 || {};
  set(box, html`${bar('고객 문자·알림톡', { back })}<form class="pad ops" id="nf">
    <p class="muted small">고객이 신청한 <b>희망 차량 입고</b>(희망 매물 문의와 같은 모델이 공개될 때)와 <b>관심차량 가격 인하</b>를 알림톡으로 알립니다. 발신번호를 넣으면 알림톡을 못 받은 고객에게 문자로 대신 보냅니다(선택).</p>
    <label class="sw sw--sm"><input type="checkbox" name="on" ${C.on === true ? raw('checked') : ''}><span><b>고객에게 발송하기</b></span></label>
    <label class="f"><span>문자 발신번호(선택, 솔라피에 등록한 번호)</span><input name="from" inputmode="tel" maxlength="20" value="${C.from || ''}" placeholder="예: 02-1234-5678"></label>
    <details class="f" open><summary>카카오 알림톡</summary>
      <label class="f"><span>채널 ID(pfId)</span><input name="pfId" maxlength="60" value="${C.pfId || ''}"></label>
      <label class="f"><span>입고 안내 템플릿 ID</span><input name="tstock" maxlength="60" value="${C.tpl?.stock || ''}"></label>
      <label class="f"><span>가격 인하 템플릿 ID</span><input name="tprice" maxlength="60" value="${C.tpl?.price || ''}"></label></details>
    <button class="btn btn--main btn--block ops-save">저장</button>
    <h2 class="ops-h">발송 키</h2>
    <p class="muted small">${st.err ? `상태를 읽지 못했습니다: ${st.err}` : st.hasKey ? '등록됨(다시 보여 주지 않습니다)' : '등록 전 · 키가 없으면 보내지 않고 기록만 남깁니다'}</p>
    <div class="grid2"><label class="f"><span>API Key</span><input id="nk" autocomplete="off"></label><label class="f"><span>API Secret</span><input id="ns" type="password" autocomplete="off"></label></div>
    <button class="btn btn--line btn--block" type="button" id="nkey">키 등록</button>
    <div class="ops-row"><label class="f"><span>시험 받을 번호</span><input id="nt" inputmode="tel" maxlength="13" placeholder="010…"></label><button class="btn btn--line" type="button" id="ntest">시험 발송</button></div>
    <h2 class="ops-h">최근 발송</h2>
    ${L.length ? html`<ul class="dh-list">${L.map(x => html`<li><span class="ops-log"><b>${KIND[x.kind] || x.kind} · ${x.to}</b><small>${x.err || String(x.text || '').split('\n')[1] || ''}</small></span><small class="tag tag--${(ST[x.status] || ST.skipped)[1]}">${(ST[x.status] || ST.skipped)[0]}</small></li>`)}</ul>` : html`<p class="muted small">아직 기록이 없습니다.</p>`}
  </form>`);
  const F = $('#nf', box);
  F.onsubmit = e => {
    e.preventDefault();
    const from = F.from.value.replace(/\D/g, '');
    if (F.on.checked && from && !/^0\d{8,10}$/.test(from)) return toast('발신번호를 확인해 주세요', 'bad');
    if (F.on.checked && !from && !(F.pfId.value.trim() && (F.tstock.value.trim() || F.tprice.value.trim()))) return toast('알림톡 채널 ID·템플릿 ID나 발신번호가 필요합니다', 'bad');
    const o = { on: F.on.checked, from, pfId: F.pfId.value.trim(), tpl: { stock: F.tstock.value.trim(), price: F.tprice.value.trim() } };
    busy($('.ops-save', F), '저장 중…', async () => { try { await write(['appSettings', 'notify'], o); toast('저장했습니다'); } catch (err) { toast(api.errText(err), 'bad'); } });
  };
  $('#nkey', box).onclick = ev => busy(ev.target, '등록 중…', async () => { try { await call('setKey', { key: $('#nk', box).value, secret: $('#ns', box).value }); $('#nk', box).value = $('#ns', box).value = ''; toast('키를 등록했습니다'); } catch (err) { toast(err.message, 'bad'); } });
  $('#ntest', box).onclick = ev => busy(ev.target, '보내는 중…', async () => { try { const r = await call('test', { to: $('#nt', box).value }); toast(r.status === 'sent' ? '시험 문자를 보냈습니다' : `보내지 않았습니다: ${r.err}`, r.status === 'sent' ? '' : 'bad'); } catch (err) { toast(err.message, 'bad'); } });
}
