// 독립형 미리보기 창. 등록 화면(이 파일)이 값을 보내고, 창(preview.html)이 실제 고객용 상세 페이지를 그린다.
// 창을 새로고침하거나 관리자 화면을 다시 열어도 창이 보내는 신호(ping)로 다시 이어진다.
import { toast, uid } from '../../js/core/util.js';

const NAME = 'partners-preview', PAGE = new URL('../preview.html', import.meta.url).href, sid = uid();
let win = null, src = null, rev = 0, T;
const live = () => src && src.alive();
export function attachPreview(getData, alive) { src = { getData, alive }; touchPreview(); }
export function touchPreview() { rev++; clearTimeout(T); T = setTimeout(push, 150); }
async function push() {
  if (!win || win.closed || !live()) return;
  const my = rev, from = src;
  try { const d = await from.getData(); if (my === rev && from === src) win.postMessage({ type: 'partners-pvwin', sid, rev, ...JSON.parse(JSON.stringify(d)) }, location.origin); } catch (e) { console.error(e); }
}
export function openPreviewWindow() {
  const h = Math.min(960, screen.availHeight - 60), w = Math.min(520, screen.availWidth), left = (screen.availLeft || 0) + Math.max(0, screen.availWidth - w - 24);
  // 같은 이름의 창이 있으면 그 창을 다시 쓴다
  const x = window.open('', NAME, `popup,width=${w},height=${h},left=${left},top=24`);
  if (!x) return toast('미리보기 창이 차단되었습니다. 주소창의 팝업 차단을 해제한 뒤 다시 눌러 주세요.', 'bad');
  win = x; let at = ''; try { at = x.location.href; } catch {}
  if (!at.startsWith(PAGE)) x.location.replace(PAGE); else push();
  x.focus();
}
addEventListener('message', e => {
  if (e.origin !== location.origin || e.data?.type !== 'partners-pvwin-ping' || !e.source) return;
  win = e.source;
  if (!live()) return win.postMessage({ type: 'partners-pvwin-off' }, location.origin);
  if (e.data.have === `${sid}:${rev}`) win.postMessage({ type: 'partners-pvwin-ok' }, location.origin); else push();
});
