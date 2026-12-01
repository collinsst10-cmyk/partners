// 유입 경로와 이용 기록. 개인을 식별하는 정보는 담지 않으며, 관리자가 수집을 켠 경우에만 기록한다.
import { fs, configured } from './firebase.js';
import { uid } from './util.js';
import { demo } from './demo-flag.js';

const ss = { get: k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} } };
export const ADMIN_HINT = 'partners-admin';
export const adminHint = () => { try { return localStorage.getItem(ADMIN_HINT) === '1'; } catch { return false; } };
const framed = window.parent !== window;

export const sid = (() => { let s = ss.get('sid'); if (!s) ss.set('sid', s = uid(16)); return s; })();
// 처음 들어온 경로를 세션 동안 유지한다
export const src = (() => {
  const q = new URLSearchParams(location.search), g = (k, n) => (q.get(k) || '').slice(0, n), o = {};
  if (q.get('utm_source')) {
    for (const [k, n] of [['source', 60], ['medium', 60], ['campaign', 80], ['content', 80]]) { const v = g('utm_' + k, n); if (v) o[k] = v; }
    ss.set('src', o); return o;
  }
  const saved = ss.get('src'); if (saved) return saved;
  try { const r = document.referrer && new URL(document.referrer).hostname; if (r && r !== location.hostname) o.ref = r.slice(0, 80); } catch {}
  ss.set('src', o); return o;
})();

let on = false;
export async function track(t, d = {}) {
  if (!on) return;
  try {
    const f = await fs(), e = { t, sid, at: f.serverTimestamp(), dev: matchMedia('(max-width:860px)').matches ? 'm' : 'pc' };
    for (const k of ['page', 'v', 'q', 'n']) if (d[k] != null && d[k] !== '') e[k] = d[k];
    if (Object.keys(src).length) e.src = src;
    await f.addDoc(f.collection(f.db, 'events'), e);
  } catch {}
}
// 같은 세션에서 한 번만 세는 기록
export function trackOnce(t, key, d) { const k = `ev:${t}:${key}`; if (!on || ss.get(k)) return; ss.set(k, 1); track(t, d); }

// 관리자와 미리보기 화면은 집계하지 않는다
export function startTracking(home, page, vehicleId) {
  on = configured && home?.analytics === true && !framed && !demo && !adminHint();
  if (!on) return;
  trackOnce('visit', 's', { page });
  if (page === 'home') trackOnce('home', 's', { page });
  document.addEventListener('click', e => {
    const a = e.target.closest?.('a[href]'); if (!a) return;
    // 버튼 클릭은 관심의 표시일 뿐이며 상담이나 계약으로 세지 않는다
    if (a.dataset.hm) track('model', { page, q: { model: a.dataset.hm } });
    if (a.dataset.ev) track(a.dataset.ev, { page, v: a.dataset.v });
    if (a.href.startsWith('tel:')) track('tel', { page, v: vehicleId });
    else if (/(^|\.)kakao\.com$|^kko\.to$/.test(a.hostname)) track('kakao', { page, v: vehicleId });
    else if (a.dataset.video) track('video', { page, v: a.dataset.video });
  }, true);
}
