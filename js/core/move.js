// 목록과 상세 사이의 이동: 스크롤 위치 복원, 사진 전환, 뒤로 가기
import { $ } from './util.js';

const ROOT = new URL('../../', import.meta.url);
const ss = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch {} } };

// 목록을 떠날 때 위치를 기억하고, 뒤로 가기로 돌아오면 내용이 그려진 뒤 복원한다. 반환한 함수를 그린 다음에 부른다
export function keepScroll() {
  const key = () => 'y:' + location.pathname + location.search, seen = Date.now();
  try { history.scrollRestoration = 'manual'; } catch {}
  addEventListener('pagehide', () => ss.set(key(), Math.round(scrollY)));
  // 화면이 통째로 보존된 채 돌아왔는데 오래됐으면 가격과 판매 상태를 새로 받는다
  addEventListener('pageshow', e => { if (e.persisted && Date.now() - seen > 3e5) location.reload(); });
  const t = performance.getEntriesByType('navigation')[0]?.type;
  return () => { const y = +ss.get(key()); if (t !== 'navigate' && y > 0) scrollTo({ top: y, behavior: 'instant' }); };
}

/* 새로 들어온 화면은 맨 위에서 시작한다. 아이폰에서 화면 전환·사진 로딩 뒤 한 칸씩 넘김(스냅) 위치가 아래 칸으로 잡히는 경우가 있어
   사용자가 손대기 전까지 몇 번 더 맨 위로 맞춘다. 뒤로 가기로 돌아온 경우는 그대로 둔다 */
export function startAtTop() {
  if (performance.getEntriesByType('navigation')[0]?.type !== 'navigate') return () => {};
  try { history.scrollRestoration = 'manual'; } catch {}
  let touched = false; for (const ev of ['touchstart', 'wheel', 'keydown']) addEventListener(ev, () => { touched = true; }, { once: true, passive: true });
  const go = () => { if (!touched && scrollY > 0) scrollTo({ top: 0, behavior: 'instant' }); };
  addEventListener('pagereveal', go, { once: true }); addEventListener('load', go, { once: true });
  return () => { go(); requestAnimationFrame(() => requestAnimationFrame(go)); [150, 400, 900].forEach(t => setTimeout(go, t)); };
}

/* 사진이 목록에서 상세로 이어지는 전환. 지원하지 않는 브라우저에서는 그냥 이동한다 */
const NAME = 'partners-car', img = id => $(`[data-car="${CSS.escape(id)}"] img`);
export function morphFrom(root = document) {
  root.addEventListener('click', e => {
    const el = e.target.closest?.('[data-car]'); if (!el || !e.target.closest('a') || e.metaKey || e.ctrlKey) return;
    const i = img(el.dataset.car), pic = $('img', el); if (!pic?.naturalWidth) return;
    // 상세 화면은 같은 차량의 사진일 때만 이 값을 쓴다. 가격은 넘기지 않고 항상 새로 받는다
    ss.set('car-pic', JSON.stringify({ id: el.dataset.car, src: pic.currentSrc || pic.src }));
    if (i) i.style.viewTransitionName = NAME;
  }, true);
  addEventListener('pageswap', e => {
    setTimeout(clear, 600);
    const t = e.viewTransition; if (!t) return;
    t.ready.catch(() => {}); t.finished.catch(() => {});
  });
  addEventListener('pagereveal', e => {
    if (!e.viewTransition) return;
    e.viewTransition.ready.catch(() => {}); e.viewTransition.finished.catch(() => {});
    let id; try { id = new URL(navigation.activation.from.url).searchParams.get('id'); } catch {}
    const i = id && img(id); if (!i) return;
    i.style.viewTransitionName = NAME; e.viewTransition.finished.catch(() => {}).finally(clear);
  });
  const clear = () => document.querySelectorAll('[data-car] img').forEach(i => { i.style.viewTransitionName = ''; });
  addEventListener('pageshow', e => { if (e.persisted) clear(); });
}

// 사이트 안에서 왔으면 온 곳으로, 공유 링크로 바로 들어왔으면 판매 차량 목록으로
export function goBack() {
  let inner = false; try { const r = new URL(document.referrer); inner = r.origin === ROOT.origin && r.pathname.startsWith(ROOT.pathname); } catch {}
  if (inner && history.length > 1) history.back(); else location.href = new URL('cars/', ROOT);
}
