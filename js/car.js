import { $, $$, set, html, toast } from './core/util.js';
import { configured } from './core/firebase.js';
import * as api from './core/public-api.js';
import { renderDetail, renderMissing, shareLink, carShareUrl, faqBlock } from './core/detail.js';
import { fullName, relatedCars } from './core/model.js';
import { adminBar, wish, setWish } from './core/site.js';
import { miniCard } from './core/showcard.js';
import { goBack, morphFrom, startAtTop } from './core/move.js';
import { startTracking, track, trackView, trackWish } from './core/track.js';
import { enhance } from './core/buyflow.js';
import { loanTerms } from './core/calc.js';

const root = $('#root'), q = new URLSearchParams(location.search), opened = Date.now();
const toTop = startAtTop(); // 상세는 항상 맨 위(사진·가격 화면)에서 시작
const preview = q.has('preview') && window.parent !== window;

$('#back').onclick = goBack;
function brand(h) {
  if (!h) return; const el = $('[data-brand]');
  set(el, h.logoUrl ? html`<img src="${h.logoUrl}" alt="${h.brandName}">` : html`${h.brandName}`);
}
let listing; // 관련 차량 목록은 한 번만 받는다
const loadListing = () => listing ??= Promise.all([api.getListed(), api.getFeatured().catch(() => [])]).catch(e => { listing = null; throw e; });
async function related(v, any = false) {
  try {
    const [list, feats] = await loadListing(), cars = relatedCars(v, list, new Set(feats.map(f => f.id)), any), box = $('#others');
    if (!cars.length || !box) return;
    set($('.rels__list', box), html`${cars.map(miniCard)}`); box.hidden = false;
  } catch (e) { console.error(e); }
}

if (preview) {
  // 관리자 미리보기: 아직 저장하지 않은 값을 부모 창에서 받아 같은 컴포넌트로 그린다
  document.body.classList.add('is-preview');
  let last = '';
  addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== parent || e.data?.type !== 'partners-preview') return;
    const now = JSON.stringify(e.data); if (now === last) return; last = now;
    // 다시 그려도 보던 위치(스크롤, 사진, 펼친 항목, 상담 창)를 그대로 둔다
    const y = scrollY, tr = $('.gal__track'), i = tr ? Math.round(tr.scrollLeft / tr.clientWidth) : 0, open = $$('details', root).map(d => d.open), sheet = $('.sheet', root)?.open;
    brand(e.data.home); renderDetail(root, e.data, { preview: true }); enhance(root, { ...e.data, preview: true });
    $$('details', root).forEach((d, n) => { d.open = !!open[n]; }); scrollTo(0, y);
    const t2 = $('.gal__track'); if (t2 && i) t2.scrollTo({ left: i * t2.clientWidth, behavior: 'instant' });
    if (sheet) $('.sheet', root)?.showModal();
    if (configured) related(e.data.vehicle);
  });
  // 미리보기 안에서는 다른 페이지로 이동하지 않는다
  // 전화, 카카오톡, 접수도 실행하지 않는다. 이용 기록은 startTracking 을 부르지 않으므로 남지 않는다
  const stop = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  const block = e => {
    const a = e.target.closest('a[href]');
    if (a) { stop(e); const h = a.getAttribute('href'); return toast(/^tel:/.test(h) ? '미리보기에서는 전화를 걸지 않습니다' : /kakao|kko\.to/.test(h) ? '미리보기에서는 카카오톡을 열지 않습니다' : /contact\//.test(h) ? '미리보기에서는 상담을 접수하지 않습니다' : '미리보기에서는 이동하지 않습니다'); }
    if (e.target.closest('#back,#share,#wish')) stop(e);
  };
  document.addEventListener('click', block, true); document.addEventListener('auxclick', block, true); document.addEventListener('submit', stop, true);
  window.open = () => null;
  parent.postMessage({ type: 'partners-preview-ready' }, location.origin);
} else main();

// 대표 사진은 나머지 정보를 기다리지 않고 먼저 받는다
function preloadCover(v) {
  if (!v.cover?.mid) return;
  const u = api.urls(v.id, v.cover.mid), wide = matchMedia('(min-width:900px)').matches, l = document.createElement('link');
  l.rel = 'preload'; l.as = 'image'; l.fetchPriority = 'high'; l.imageSrcset = wide ? `${u.m} 1080w, ${u.l} 2048w` : `${u.s} 480w, ${u.m} 1080w`; l.imageSizes = wide ? '62vw' : '100vw';
  document.head.append(l);
}
async function main() {
  adminBar(); morphFrom();
  const id = q.get('id') || '';
  if (!configured) return renderMissing(root, '판매 준비 중입니다.');
  if (!/^[a-z0-9]{6,40}$/.test(id)) { renderMissing(root, '주소가 올바르지 않습니다. 받으신 링크를 다시 확인해 주세요.'); return related({ id }, true); }
  addEventListener('pageshow', e => { if (e.persisted && Date.now() - opened > 3e5) location.reload(); });
  try {
    const [d, dealer, home, hot, cost] = await Promise.all([api.getVehicle(id, preloadCover), api.getDealer().catch(() => null), api.getHome().catch(() => null), api.getInterest(), api.getCost().catch(() => null)]);
    brand(home);
    if (!d) { renderMissing(root); return related({ id }, true); }
    const v = d.vehicle, sold = v.status === 'sold';
    document.title = `${fullName(v)}${sold ? ' 판매 완료' : ''} | ${home?.brandName || 'PARTNERS'}`;
    renderDetail(root, { ...d, dealer, home: home || {}, hot: hot[id], rate: loanTerms(cost), cost }, { onVideo: n => track('video', { page: 'car', v: n }) });
    enhance(root, { vehicle: v, dealer, home: home || {} }); toTop();
      startTracking(home, 'car', id); trackView(id);
    const w = $('#wish'); w.hidden = sold; w.setAttribute('aria-pressed', wish.has(id));
    w.onclick = () => { const on = !wish.has(id); setWish(id, on, v); w.setAttribute('aria-pressed', on); trackWish(id, on, 'car'); toast(on ? '관심 차량에 담았습니다' : '관심 차량에서 뺐습니다'); };
    $('#share').onclick = () => shareLink(document.title, carShareUrl(id, location.href.split('#')[0]));
    if (!sold) api.getContents('faq').then(f => { const b = faqBlock(f); if (b) $('.body', root)?.insertAdjacentHTML('beforeend', String(b)); }).catch(e => console.error(e));
    if (sold) related(v, true); else (window.requestIdleCallback || setTimeout)(() => related(v), { timeout: 1500 });
  } catch (e) { console.error(e); renderMissing(root, '차량 정보를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.', true); }
}
$('#share').onclick ??= () => shareLink(document.title, location.href);
