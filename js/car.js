import { $, set, html, toast } from './core/util.js';
import { configured } from './core/firebase.js';
import * as api from './core/public-api.js';
import { renderDetail, renderMissing, otherCard, shareLink } from './core/detail.js';
import { fullName, isListed } from './core/model.js';
import { adminBar, wish } from './core/site.js';
import { startTracking, trackOnce, track } from './core/track.js';
import { enhance } from './core/buyflow.js';

const root = $('#root'), q = new URLSearchParams(location.search);
const preview = q.has('preview') && window.parent !== window;

$('#back').onclick = () => {
  let inner = false; try { inner = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch {}
  if (inner && history.length > 1) history.back(); else location.href = '../';
};
function brand(h) {
  if (!h) return; const el = $('[data-brand]');
  set(el, h.logoUrl ? html`<img src="${h.logoUrl}" alt="${h.brandName}">` : html`${h.brandName}`);
}

if (preview) {
  // 관리자 미리보기: 아직 저장하지 않은 값을 부모 창에서 받아 같은 컴포넌트로 그린다
  document.body.classList.add('is-preview');
  addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== parent || e.data?.type !== 'partners-preview') return;
    const y = scrollY; brand(e.data.home); renderDetail(root, e.data, { preview: true }); enhance(root, { ...e.data, preview: true }); scrollTo(0, y);
  });
  // 미리보기 안에서는 다른 페이지로 이동하지 않는다
  document.addEventListener('click', e => { const a = e.target.closest('a[href]'); if (a) { e.preventDefault(); toast(`연결: ${a.getAttribute('href')}`); } if (e.target.closest('#back,#share')) e.stopImmediatePropagation(); }, true);
  parent.postMessage({ type: 'partners-preview-ready' }, location.origin);
} else main();

async function main() {
  adminBar();
  const id = q.get('id') || '';
  if (!configured) return renderMissing(root, '판매 준비 중입니다.');
  if (!/^[a-z0-9]{6,40}$/.test(id)) { renderMissing(root, '주소가 올바르지 않습니다. 받으신 링크를 다시 확인해 주세요.'); return others(id); }
  try {
    const [d, dealer, home] = await Promise.all([api.getVehicle(id), api.getDealer().catch(() => null), api.getHome().catch(() => null)]);
    brand(home);
    if (!d) { renderMissing(root); return others(id); }
    const name = fullName(d.vehicle);
    document.title = `${name}${d.vehicle.status === 'sold' ? ' 판매 완료' : ''} | ${home?.brandName || 'PARTNERS'}`;
    renderDetail(root, { ...d, dealer, home: home || {} });
    enhance(root, { vehicle: d.vehicle, dealer, home: home || {} });
    startTracking(home, 'car', id); trackOnce('view', id, { page: 'car', v: id });
    const w = $('[data-wish]', root);
    if (w) { w.setAttribute('aria-pressed', wish.has(id)); w.onclick = () => { const on = !wish.has(id); wish.set(id, on); w.setAttribute('aria-pressed', on); if (on) track('wish', { page: 'car', v: id }); toast(on ? '관심 차량에 담았습니다' : '관심 차량에서 뺐습니다'); }; }
    $('#share').onclick = () => shareLink(document.title, location.href.split('#')[0]);
    if (d.vehicle.status === 'sold') others(id);
  } catch (e) { console.error(e); renderMissing(root, '차량 정보를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.', true); }
}
async function others(id) {
  try {
    const list = (await api.getListed()).filter(v => v.id !== id && v.status === 'available' && isListed(v)).slice(0, 6);
    if (!list.length) return;
    set($('.others__list'), html`${list.map(v => otherCard(v, api.urls(v.id, v.cover.mid).s))}`); $('#others').hidden = false;
  } catch (e) { console.error(e); }
}
$('#share').onclick ??= () => shareLink(document.title, location.href);
