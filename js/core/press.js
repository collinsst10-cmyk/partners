// 누름 반응(v3.74): 눌린 순간 살짝 작아지고 흐려짐 + 가벼운 진동. 고객 화면·업무앱 공통(관리자 PC 제외).
// v4.17 고객 화면: 어두운 버튼은 밝아지고(불이 들어오듯) 밝은 버튼은 살짝 어두워짐. 짧게 탭해도 0.12초는 보이고,
// 다른 화면으로 가는 링크는 다음 화면이 뜰 때까지 눌린 상태를 유지한다.
// - 안드로이드(Chrome·삼성 인터넷): navigator.vibrate
// - iOS 18 이상 Safari: 숨긴 <input type=checkbox switch> 라벨을 눌러 시스템 햅틱을 낸다(진동 API 없음)
// - 그 외(iOS 17 이하 등)는 화면 효과만. 요소에 data-nopress를 달면 제외.
const SEL = 'a[href],button,[role=button],[role=tab],[role=option],label,summary,select,input[type=checkbox],input[type=radio],input[type=button],input[type=submit],[data-press]';
const MOVE = 10; // px: 이 이상 움직이면 스크롤로 보고 취소

if (!location.pathname.includes('/admin/') && !window.__press) {
  window.__press = 1;
  const de = document.documentElement;
  let el = null, x = 0, y = 0, iosLbl = null;

  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  const canVibe = !ios && typeof navigator.vibrate === 'function';

  const target = (t) => {
    const e = t?.closest?.(SEL);
    if (!e || e.closest('[data-nopress]') || e.disabled || e.getAttribute('aria-disabled') === 'true') return null;
    return e;
  };
  const biz = location.pathname.includes('/biz/');
  const MIN = 120; // ms: 짧은 탭도 이만큼은 눌린 모습이 보이게
  let downAt = 0;
  const off = () => { if (el) { el.classList.remove('is-press'); el = null; } };
  // 버튼 바탕이 밝은지(흰 버튼 등): 밝으면 어둡게, 어둡거나 투명하면 밝게 반응
  // 바탕이 비어 있으면(글자·테두리만 있는 버튼) 'ghost': 옅은 흰 바탕이 깔린다
  const tone = (e) => {
    const cs = getComputedStyle(e), m = cs.backgroundColor.match(/[\d.]+/g);
    if (cs.backgroundImage !== 'none' || e.closest('.tabbar,.mnav,.tab-dock')) return '';
    if (!m || (m[3] !== undefined && +m[3] < 0.15)) return 'ghost';
    if (m[3] !== undefined && +m[3] < 0.5) return '';
    return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255 > 0.6 ? 'light' : '';
  };

  const haptic = () => {
    if (canVibe) { try { navigator.vibrate(8); } catch {} return; }
    if (!ios) return;
    if (!iosLbl) {
      const l = document.createElement('label');
      l.setAttribute('aria-hidden', 'true');
      l.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
      l.innerHTML = '<input type="checkbox" switch tabindex="-1">';
      l.dataset.nopress = '';
      l.addEventListener('click', (ev) => ev.stopPropagation()); // 바깥 클릭으로 닫히는 시트 등에 안 닿게
      document.body.appendChild(l);
      iosLbl = l;
    }
    iosLbl.click();
  };

  addEventListener('pointerdown', (e) => {
    if (e.button > 0 || !e.isPrimary) return;
    off();
    const t = target(e.target);
    if (!t) return;
    el = t; x = e.clientX; y = e.clientY;
    t.classList.toggle('is-press-lg', t.offsetWidth > 240 || t.offsetHeight > 120);
    t.classList.remove('is-rel');
    if (!biz) { const k = tone(t); t.classList.toggle('is-press-light', k === 'light'); t.classList.toggle('is-press-ghost', k === 'ghost'); }
    downAt = performance.now();
    t.classList.add('is-press');
  }, { capture: true, passive: true });

  addEventListener('pointermove', (e) => {
    if (el && (Math.abs(e.clientX - x) > MOVE || Math.abs(e.clientY - y) > MOVE)) off();
  }, { capture: true, passive: true });

  const up = (e) => {
    if (!el) return;
    const t = el; el = null;
    if (canVibe && e.pointerType !== 'mouse') haptic(); // 스크롤로 취소되지 않은 탭만
    const rel = () => {
      if (el === t || t.classList.contains('is-go')) return; // 다시 눌렸거나 화면 이동 중
      t.classList.remove('is-press');
      // 원래 애니메이션이 있는 요소는 손대지 않고 바로 복귀
      if (getComputedStyle(t).animationName === 'none') {
        t.classList.add('is-rel');
        setTimeout(() => t.classList.remove('is-rel'), biz ? 200 : 260);
      }
    };
    const wait = biz ? 0 : MIN - (performance.now() - downAt);
    wait > 0 ? setTimeout(rel, wait) : rel();
  };
  // 다른 화면으로 가는 링크: 다음 화면이 뜰 때까지 눌린 상태 유지(늦게 열려도 눌렸다는 것을 안다)
  if (!biz) {
    addEventListener('click', (e) => {
      const a = e.target.closest?.('a[href]');
      if (!a || a.target === '_blank' || a.hasAttribute('download') || e.metaKey || e.ctrlKey || e.shiftKey || a.closest('[data-nopress]')) return;
      setTimeout(() => {
        if (e.defaultPrevented) return;
        const u = new URL(a.href, location.href);
        if (!/^https?:$/.test(u.protocol) || (u.pathname === location.pathname && u.search === location.search)) return;
        a.classList.remove('is-rel'); a.classList.add('is-press', 'is-go');
        setTimeout(() => a.classList.remove('is-press', 'is-go'), 4000); // 이동이 막혔을 때 되돌림
      });
    });
    addEventListener('pageshow', () => document.querySelectorAll('.is-go').forEach(a => a.classList.remove('is-press', 'is-go')));
  }
  addEventListener('pointerup', up, { capture: true, passive: true });
  addEventListener('pointercancel', off, { capture: true, passive: true });
  addEventListener('scroll', off, { capture: true, passive: true });

  // iOS 햅틱은 실제 탭(click) 안에서만 허용된다
  if (ios) addEventListener('click', (e) => {
    if (!e.isTrusted || e.target === iosLbl || iosLbl?.contains(e.target)) return;
    if (target(e.target) && !e.target.closest?.('input[type=checkbox],input[type=radio],label,select')) haptic();
  }, { capture: true, passive: true });

  de.classList.add('has-press');
  if (!biz) de.classList.add('has-press2');
}
