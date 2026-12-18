// 유입 경로와 이용 기록. 개인을 식별하는 정보는 담지 않으며, 관리자가 수집을 켠 경우에만 기록한다.
import { fs, configured } from './firebase.js';
import { uid } from './util.js';
import { demo } from './demo-flag.js';
import { siteKeys } from '../config.js';
import { DW_KEYS } from './model.js';
export { DW_KEYS };

const ss = { get: k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} } };
export const ADMIN_HINT = 'partners-admin';
export const adminHint = () => { try { return localStorage.getItem(ADMIN_HINT) === '1'; } catch { return false; } };
const framed = window.parent !== window;

export const sid = (() => { let s = ss.get('sid'); if (!s) ss.set('sid', s = uid(16)); return s; })();
// 처음 들어온 경로를 세션 동안 유지한다.
// 출처가 없는 방문(직접 재방문)은 이 기기에 남긴 마지막 출처를 30일 동안 다시 쓴다(소개 링크 포함, 이름·연락처 없음)
const SRC_KEEP = 30 * 864e5;
// 대표용 짧은 출처 표시(?s=kakao 등). 업무앱 '출처 링크'가 붙인다
export const SHARE_SRC = { kakao: '카카오톡', sms: '문자', youtube: '유튜브', instagram: '인스타그램', blog: '블로그', daangn: '당근', etc: '기타' }; // daangn: 홍보 만들기(v4.65) 당근 글 링크
// 앱 안 브라우저는 이전 주소를 넘기지 않는 경우가 많아 기기 정보로 구분한다
export function inApp(ua = navigator.userAgent) {
  return /KAKAOTALK/i.test(ua) ? 'kakao' : /Instagram/.test(ua) ? 'instagram' : /FBAN|FBAV|FB_IAB/.test(ua) ? 'facebook'
    : /NAVER\(inapp/i.test(ua) ? 'naver' : /DaumApps/i.test(ua) ? 'daum' : /\bBAND\//.test(ua) ? 'band' : /YouTube/i.test(ua) ? 'youtube' : '';
}
export function readSrc(search = location.search, referrer = document.referrer, ua = navigator.userAgent, host = location.hostname) {
  const q = new URLSearchParams(search), g = (k, n) => (q.get(k) || '').slice(0, n), o = {};
  // 회원 지인 추천 링크(?ref=회원 추천 코드): 이번 방문의 상담·계약에 추천 회원을 남긴다(관리자 '지인 추천'에서 확인)
  const rc = (q.get('ref') || '').toUpperCase();
  if (/^[A-Z0-9]{6,10}$/.test(rc)) return { source: 'referral', medium: 'member', content: rc };
  if (q.get('utm_source')) {
    for (const [k, n] of [['source', 60], ['medium', 60], ['campaign', 80], ['content', 80]]) { const v = g('utm_' + k, n); if (v) o[k] = v; }
    return o;
  }
  const s = g('s', 20).toLowerCase();
  if (SHARE_SRC[s]) { o.source = s; o.medium = 'share'; const c = g('c', 40); if (c) o.campaign = c; return o; }
  try { const r = referrer && new URL(referrer).hostname; if (r && r !== host) o.ref = r.slice(0, 80); } catch {}
  if (!o.ref) { const a = inApp(ua); if (a) { o.source = a; o.medium = 'inapp'; } }
  return o;
}
export const src = (() => {
  // 같은 세션 안에서는 처음 경로를 유지한다(출처 표시가 붙은 링크로 다시 들어온 경우만 바꾼다)
  const saved = ss.get('src'); if (saved && !/[?&](ref|utm_source|s)=/.test(location.search)) return saved;
  let o = readSrc(); const has = Object.keys(o).length;
  try {
    if (has) localStorage.setItem('psrc', JSON.stringify({ o, at: Date.now() }));
    else { const l = JSON.parse(localStorage.getItem('psrc')); if (l?.o && Date.now() - l.at < SRC_KEEP) o = l.o; }
  } catch {}
  ss.set('src', o); return o;
})();

// 같은 기기를 하루 넘게 구분하기 위한 임시 번호. 수집이 켜진 경우에만 만들고, 이름·연락처와 연결하지 않는다
const ls = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const visitor = () => { let v = ls.get('pvid'); if (typeof v !== 'string' || !/^[a-z0-9]{16}$/.test(v)) ls.set('pvid', v = uid(16)); return v; };

let on = false;
export async function track(t, d = {}) {
  if (!on) return;
  try {
    const f = await fs(), e = { t, sid, vid: visitor(), at: f.serverTimestamp(), dev: matchMedia('(max-width:860px)').matches ? 'm' : 'pc' };
    for (const k of ['page', 'v', 'q', 'n']) if (d[k] != null && d[k] !== '') e[k] = d[k];
    const c = cond(d.c); if (c) e.c = c;
    if (Object.keys(src).length) e.src = src;
    ga(t, d);
    await f.addDoc(f.collection(f.db, 'events'), e);
  } catch {}
}
/* Google Analytics 4: 측정 ID가 있고 이용 통계가 켜진 경우만. 광고 신호·개인 식별 정보는 보내지 않는다.
   우리 기록 이름을 GA 이름으로 바꿔 전환(문의·전화·카카오톡)을 GA에서 바로 볼 수 있게 한다 */
const GA_NAME = { lead: 'generate_lead', tel: 'click_tel', kakao: 'click_kakao', wish: 'add_to_wishlist', view: 'view_item', share: 'share', search: 'search', consult: 'consult_click', chat: 'chat_start', cta: 'cta_click' };
function startGa() {
  if (!/^G-[A-Z0-9]{4,15}$/.test(siteKeys.ga || '') || window.gtag) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  gtag('js', new Date());
  gtag('config', siteKeys.ga, { allow_google_signals: false, allow_ad_personalization_signals: false, ...(src.source ? { campaign_source: src.source, campaign_medium: src.medium, campaign_name: src.campaign } : {}) });
  const s = document.createElement('script'); s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${siteKeys.ga}`; document.head.append(s);
}
function ga(t, d) {
  if (!window.gtag || !GA_NAME[t]) return;
  const p = { page_type: d.page || '' }; if (d.v) p.item_id = String(d.v).slice(0, 40);
  window.gtag('event', GA_NAME[t], p);
}
// 추천 조건: 정해진 선택지 값만 남긴다(자유 입력·연락처·위치는 받지 않는다)
export const COND = ['budget', 'people', 'purpose', 'distance', 'charge', 'taste', 'model', 'timing', 'prio'];
function cond(c) {
  if (!c || typeof c !== 'object') return null; const o = {};
  for (const k of COND) if (typeof c[k] === 'string' && /^[\w .-]{1,20}$/.test(c[k])) o[k] = c[k];
  return Object.keys(o).length ? o : null;
}
// 같은 세션에서 한 번만 세는 기록
export function trackOnce(t, key, d) { const k = `ev:${t}:${key}`; if (!on || ss.get(k)) return; ss.set(k, 1); track(t, d); }
// 차량 조회: 같은 기기에서 같은 차는 24시간에 한 번만 센다(새로고침·재방문 포함)
const DAY = 864e5;
export function trackView(id, page = 'car') {
  if (!on || !id) return;
  const now = Date.now(), m = ls.get('pview') || {};
  for (const k in m) if (!(now - m[k] < DAY)) delete m[k];
  if (m[id]) return ls.set('pview', m);
  m[id] = now; ls.set('pview', m); track('view', { page, v: id });
}
// 관심 등록과 해제. 현재 인원은 관리자 화면에서 기기별 마지막 상태로 계산한다
export const trackWish = (id, added, page) => track(added ? 'wish' : 'unwish', { page, v: id });

// 차량 추천: 시작은 세션당 한 번, 완료는 같은 조건이면 세션당 한 번(다시 고르기·새로고침 중복 제외)
// n=추천 차량 수(0이면 재고 미충족), c=선택한 조건
export const recStart = page => trackOnce('rs', 's', { page });
export function recDone(c, n, page) { const k = JSON.stringify(cond(c) || {}); trackOnce('find', k, { page, n, c }); }
// 추천 결과에서 상담·희망 매물로 넘어간 기록(같은 세션·같은 종류는 한 번)
export const recNext = (kind, page) => trackOnce('rnext', kind, { page, v: kind });

// 차량 상세 섹션별 체류(초): 상세를 한 번 볼 때 기록 1건('sec', page 'dw.초.초…', n=마지막으로 본 섹션 번호).
// 순서는 화면 순서와 무관하게 고정한다(화면 순서를 바꿔도 지난 기록을 같은 뜻으로 읽기 위해). 섹션당 최대 999초
let dw = null;
const dwTick = () => { if (!dw) return; const i = dw.cur(); if (i >= 0 && document.visibilityState === 'visible') dw.s[i] += Math.min(600, (Date.now() - dw.at) / 1000); dw.at = Date.now(); if (i >= 0) dw.last = i; };
function dwFlush() {
  if (!dw) return; dwTick();
  if (dw.s.some(x => x >= 1)) track('sec', { page: 'dw.' + dw.s.map(x => Math.min(999, Math.round(x))).join('.'), v: dw.id, n: dw.last + 1 });
  dw.s = dw.s.map(() => 0);
}
// cur(): 지금 보이는 섹션의 DW_KEYS 번호. 같은 차를 다시 그리면 이어서 센다
export function dwellStart(id, cur) {
  if (!on) return;
  if (dw?.id !== id) { dwFlush(); dw = { id, s: DW_KEYS.map(() => 0), at: Date.now(), last: 0 }; }
  dw.cur = cur;
}
export const dwellMove = () => dwTick();
addEventListener('pagehide', dwFlush);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') dwFlush(); else if (dw) dw.at = Date.now(); });

// 관리자와 미리보기 화면은 집계하지 않는다
export function startTracking(home, page, vehicleId) {
  on = configured && home?.analytics === true && !framed && !demo && !adminHint();
  if (!on) return;
  startGa();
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
