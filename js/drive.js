// 매물로 떠나는 짧은 차 영상(v5.200). 차량 보기 버튼 = 차가 달려옴, 하단 매물조회 = 차 위를 훑고 지나감.
// 휴대폰 HOME에서만, 방문(탭)마다 영상별로 한 번. HOME이 다 뜬 뒤 미리 받아 두고, 못 받았거나 바로 재생되지 않으면 영상 없이 그대로 이동한다
import { $ } from './core/util.js';
import { tabCurrent } from './core/site.js';

const CLIPS = { drive: 'assets/hero/drive.mp4', glide: 'assets/hero/glide.mp4' };
const GO_AT = 1120, START_WAIT = 350, GIVEUP = 8000; // ms: 영상이 어두워질 때 이동, 재생 시작을 기다리는 한도, 이동이 막혔을 때 되돌림
// 영상 속 차가 HOME의 차와 겹치는 자리(#heroRig 너비 기준: 왼쪽, 위, 너비)
const AT = { x: .0098, y: -.577, w: .9804, ratio: 16 / 9 };
const usable = () => matchMedia('(max-width:640px)').matches && !matchMedia('(prefers-reduced-motion:reduce)').matches && !navigator.connection?.saveData;
const KEY = 'partners-drive-', ready = {};
const seen = k => { try { return !!sessionStorage.getItem(KEY + k); } catch { return !!ready[k]?.seen; } };
const mark = k => { try { sessionStorage.setItem(KEY + k, '1'); } catch { ready[k].seen = true; } };
let layer = null;

function clear() { document.documentElement.classList.remove('is-drive'); layer?.remove(); layer = null; }

function play(k, href) {
  const rig = $('#heroRig').getBoundingClientRect(), v = document.createElement('video');
  const w = rig.width * AT.w, h = w * AT.ratio, l = rig.left + rig.width * AT.x, t = rig.top + rig.width * AT.y;
  layer = document.createElement('div'); layer.className = 'drive'; layer.setAttribute('aria-hidden', 'true');
  v.muted = v.playsInline = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.disablePictureInPicture = true;
  v.style.cssText = `left:${l}px;top:${t}px;width:${w}px;height:${h}px`;
  if (l > 2) v.className = 'is-inset'; // 차가 화면보다 좁게 놓이는 작은 휴대폰: 양옆도 부드럽게
  v.src = ready[k].url; layer.append(v); document.body.append(layer);
  let left = false;
  const go = () => { if (left) return; left = true; clearTimeout(late); location.href = href; setTimeout(clear, GIVEUP); };
  const late = setTimeout(go, START_WAIT);
  fetch(href).catch(() => {}); // 영상이 지나가는 동안 다음 화면을 받아 둔다
  layer.onclick = go; // 한 번 더 누르면 건너뛴다
  v.addEventListener('playing', () => {
    if (left) return;
    clearTimeout(late); mark(k); layer.classList.add('is-on'); document.documentElement.classList.add('is-drive');
    // HOME의 차 자리에서 시작해 화면을 꽉 채울 만큼 커진다(화면 비율이 달라도 가장자리가 비지 않게)
    const ox = rig.left + rig.width / 2, oy = rig.top + rig.height * .55;
    const s = 1.02 * Math.max(1, ox / (ox - l), (innerWidth - ox) / (l + w - ox), oy / (oy - t), (innerHeight - oy) / (t + h - oy));
    v.style.transformOrigin = `${ox - l}px ${oy - t}px`;
    v.animate([{ transform: 'none' }, { transform: `scale(${s})` }], { duration: 800, easing: 'ease-in-out', fill: 'forwards' });
    setTimeout(go, GO_AT);
  }, { once: true });
  v.addEventListener('error', go, { once: true });
  v.play().catch(go);
}

export function watchDrive() {
  if (!usable()) return;
  // 다른 화면 자료보다 먼저 받지 않게 한가할 때 받는다
  const load = () => Object.entries(CLIPS).forEach(([k, src]) => { if (!seen(k)) fetch(src, { priority: 'low' }).then(r => r.ok ? r.blob() : null).then(b => { if (b) ready[k] = { url: URL.createObjectURL(b) }; }).catch(() => {}); });
  const idle = () => window.requestIdleCallback ? requestIdleCallback(load, { timeout: 3000 }) : setTimeout(load, 800);
  document.readyState === 'complete' ? idle() : addEventListener('load', idle, { once: true });
  // 하단 메뉴의 공통 이동(site.js)보다 먼저 받는다
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || layer) return;
    const a = e.target.closest?.('.hero__cta .cta, .tabbar__buy'); if (!a) return;
    const k = a.classList.contains('cta') ? 'drive' : 'glide';
    // 입고 알림(상담)으로 가는 버튼, 관리자가 올린 사진·배너가 차 대신 보일 때는 그대로 이동
    if (!ready[k] || seen(k) || !usable() || !/\/cars\/$/.test(new URL(a.href).pathname) || $('#top').matches('.has-photo,.has-banner')) return;
    e.preventDefault(); if (k === 'glide') tabCurrent('buy');
    play(k, a.href);
  }, true);
  addEventListener('pageshow', e => { if (e.persisted) { clear(); tabCurrent('home'); } }); // 뒤로 가기로 되살아났을 때
}
