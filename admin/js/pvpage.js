// 미리보기 창의 화면. 서버에서 비공개 정보를 읽지 않으며, 자신을 연 관리자 화면이 보낸 내용만 보여준다.
import { $, $$ } from '../../js/core/util.js';

const stage = $('#stage'), dv = $('#dv'), fr = $('iframe'), msg = $('#msg'), state = $('#state');
const PHONE = [390, 844], PC_MIN = 1100;
let mode = 'phone', data = null, have = '', ready = false, seen = Date.now();

// 실제 휴대폰처럼 스크롤 막대가 너비를 차지하지 않게 한다
const bars = () => { try { fr.contentDocument.documentElement.style.scrollbarWidth = mode === 'phone' ? 'none' : ''; } catch {} };
function fit() {
  const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return;
  let w, h, k = 1, b = 0;
  if (mode === 'phone') {
    const bare = W <= 430; b = bare ? 0 : 10; [w, h] = PHONE;
    if (bare) { w = W; h = H; }
    else { h = Math.min(h, Math.max(640, H - 16 - b * 2)); k = Math.min(1, (H - 16 - b * 2) / h); }
    dv.className = 'pvw__dv' + (bare ? '' : ' pvw__dv--phone');
  } else {
    // 창의 가로폭을 그대로 쓴다. 창이 PC 화면보다 좁을 때만 줄여서 보여준다
    k = Math.min(1, W / PC_MIN); w = Math.round(W / k); h = Math.round(H / k); dv.className = 'pvw__dv';
  }
  dv.style.cssText = `width:${w * k + b * 2}px;height:${h * k + b * 2}px`;
  fr.style.cssText = `width:${w}px;height:${h}px;transform:${k < 1 ? `scale(${k})` : 'none'}`;
  bars();
}
function pick(m) {
  mode = m; $$('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m));
  // 화면 종류에 맞게 창 크기를 바꾼다(팝업 창에서만 동작)
  try {
    const aw = screen.availWidth, al = screen.availLeft || 0;
    if (m === 'pc' && outerWidth < Math.min(1280, aw)) { const w = Math.min(1480, aw); moveTo(Math.max(al, Math.min(screenX, al + aw - w)), screenY); resizeTo(w, outerHeight); }
    if (m === 'phone' && outerWidth > 900) resizeTo(520, outerHeight);
  } catch {}
  fit();
}
const draw = () => { if (ready && data) { fr.contentWindow.postMessage({ ...data, type: 'partners-preview' }, location.origin); msg.hidden = true; } };
const say = t => { if (state.textContent !== t) state.textContent = t; };
const ping = () => {
  if (!opener || opener.closed) return say(data ? '등록 화면이 닫혔습니다' : '');
  opener.postMessage({ type: 'partners-pvwin-ping', have }, location.origin);
  if (Date.now() - seen > 9000) say('등록 화면과 연결이 끊겼습니다');
};
addEventListener('message', e => {
  if (e.origin !== location.origin) return;
  if (e.source === fr.contentWindow && e.data?.type === 'partners-preview-ready') { ready = true; bars(); return draw(); }
  if (!opener || e.source !== opener) return;
  const d = e.data || {};
  if (d.type === 'partners-pvwin') {
    const { type, sid, rev, title, ...rest } = d; seen = Date.now(); have = `${sid}:${rev}`; data = rest; say('');
    $('#name').textContent = title || '차량 미리보기'; document.title = `미리보기: ${title || '차량'}`; draw();
  }
  if (d.type === 'partners-pvwin-ok') { seen = Date.now(); say(''); }
  if (d.type === 'partners-pvwin-off') { seen = Date.now(); say('차량 등록 화면을 떠나 있어 새 내용이 반영되지 않습니다'); }
});
$$('[data-m]').forEach(b => { b.onclick = () => pick(b.dataset.m); });
new ResizeObserver(fit).observe(stage);
fr.addEventListener('load', bars);
if (!opener) msg.textContent = '차량 등록 화면에서 ‘미리보기’를 눌러 열어 주세요.';
else { fr.src = '../car/?preview=1' + (opener.name === 'partners-demo' ? '&demo=1' : ''); ping(); setInterval(ping, 2500); }
fit();
