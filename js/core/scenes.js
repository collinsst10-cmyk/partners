// HOME 장면 전환. 영역마다 한 화면을 쓰고, 스크롤하면 메시지와 차량이 제자리에서 다음 장면으로 변한다.
// 모션 감소 설정이거나 화면이 너무 낮으면 쓰지 않고 일반 스크롤로 보여준다.
import { $, $$ } from './util.js';
import { fitRig } from './fit.js';

const LABEL = { top: '처음', inventory: '판매 차량', dealer: '대표 소개', battery: '차량 점검', youtube: '영상', reviews: '후기', find: '조건 찾기', finance: '할부', sell: '내 차 판매', select: '대표 매물', arrival: '신규 입고', lineup: '모델', poster: '브랜드' };
// 장면별 차량의 자세: x(화면 너비 %), y(화면 높이 %), s(배율), o(밝기), l(헤드라이트)
const POSE = {
  top: [0, 0, 1, 1, 1], inventory: [0, 16, .8, .08, .5], dealer: [24, 2, 1.7, .15, .5], battery: [25, -4, 2.5, .11, 1], youtube: [0, 22, 1.15, .1, 1],
  reviews: [24, 8, 1.5, .13, .7], find: [0, 24, 1.1, .15, 1], finance: [-22, 10, 1.5, .08, .6], sell: [0, 18, 1.25, .1, 1],
};
const REST = [0, 14, 1, .1, .4];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = t => t * t * (3 - 2 * t), span = (a, b, t) => ease(clamp((t - a) / (b - a)));
const inOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export function startScenes() {
  const ok = () => !matchMedia('(prefers-reduced-motion:reduce)').matches && innerHeight >= 520;
  const root = document.documentElement, hero = $('#top'), rig = $('#heroRig'), stage = $('.hero__stage'), foot = $('.foot');
  if (!ok() || !hero || !window.ResizeObserver) return;
  const fine = matchMedia('(pointer:fine)').matches;
  const layer = document.createElement('div'); layer.className = 'msgs'; layer.setAttribute('aria-hidden', 'true'); document.body.append(layer);
  const dots = document.createElement('nav'); dots.className = 'dots'; dots.setAttribute('aria-label', 'HOME 영역'); document.body.append(dots);
  let S = [], vh = innerHeight, vw = innerWidth, cur = -1, raf = 0, rest = null;

  /* 장면 목록과 메시지 위치를 다시 잰다 */
  function measure() {
    if (!ok()) return stop();
    // 장면 표시를 먼저 붙여야 켜는 순간 엉뚱한 곳(하단 정보)으로 맞춰지지 않는다
    const els = [hero, ...$$('#secs > [data-sec]').filter(e => !e.hidden)]; els.forEach(e => e.classList.add('sc'));
    root.classList.add('scenes'); vh = innerHeight; vw = innerWidth; fitRig();
    layer.textContent = '';
    S = els.map(el => {
      const id = el.id || el.dataset.sec, src = el === hero ? [$('.hero__copy', el)] : el.dataset.sec === 'poster' ? [] : [$('.eyebrow', el), $('h2', el)].filter(Boolean);
      const parts = src.map(e => {
        let x = 0, y = 0; for (let n = e; n && n !== el; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
        const c = e.cloneNode(true); c.removeAttribute('id'); c.classList.remove('msgsrc'); $$('[id]', c).forEach(n => n.removeAttribute('id'));
        const st = getComputedStyle(e); e.classList.add('msgsrc');
        return { c, x: x + el.getBoundingClientRect().left, y, w: e.offsetWidth + 1, st };
      });
      const box = document.createElement('div'); box.className = 'msg'; let m = null;
      if (parts.length) {
        const x0 = Math.min(...parts.map(p => p.x)), y0 = Math.min(...parts.map(p => p.y)), w = Math.max(...parts.map(p => p.w));
        for (const p of parts) { p.c.style.cssText = `position:absolute;left:${p.x - x0}px;top:${p.y - y0}px;width:${p.w}px;margin:0;text-align:${p.st.textAlign};font-size:${p.st.fontSize};letter-spacing:${p.st.letterSpacing};max-width:none`; box.append(p.c); }
        layer.append(box); box.style.width = w + 'px';
        // 실제 글자 폭으로 가운데를 잡는다
        let l = Infinity, r = -Infinity, b = 0; const rg = document.createRange(), o = box.getBoundingClientRect();
        box.style.transform = 'none'; for (const p of parts) { rg.selectNodeContents(p.c); for (const q of rg.getClientRects()) { l = Math.min(l, q.left); r = Math.max(r, q.right); b = Math.max(b, q.bottom); } }
        const o2 = box.getBoundingClientRect(); l -= o2.left; r -= o2.left; b -= o2.top;
        box.style.transformOrigin = `${(l + r) / 2}px ${b / 2}px`;
        m = { box, x: x0, y: y0, cx: x0 + (l + r) / 2, cy: y0 + b / 2, k: clamp((vw - 40) / Math.max(1, r - l), 1, el === hero ? 1.04 : vw > 980 ? 1.5 : 1.22) };
      }
      return { el, id, m, pose: POSE[id] || REST };
    });
    // 차량은 화면에 고정하고 장면에 따라 자세만 바꾼다
    const cs = getComputedStyle(rig), bottom = parseFloat(cs.getPropertyValue('--rb-k')) * stage.offsetHeight + parseFloat(cs.getPropertyValue('--rb-o'));
    root.style.setProperty('--rig-top', `${stage.offsetTop + stage.offsetHeight - bottom - rig.offsetHeight}px`);
    // 좁은 화면에서는 누르는 버튼이 아니라 현재 위치만 보여준다
    const tag = vw > 980 ? 'button' : 'i'; dots.ariaHidden = tag === 'i' ? 'true' : null;
    dots.innerHTML = S.map((s, i) => `<${tag} ${tag === 'i' ? '' : 'type="button"'} data-i="${i}"><span>${LABEL[s.id] || ''}</span></${tag}>`).join('');
    // 내용이 늦게 채워져 높이가 바뀌어도 보고 있던 장면에 그대로 머문다
    const keep = rest && S.findIndex(s => s.el === rest); if (keep > 0 && Math.abs(S[keep].el.getBoundingClientRect().top) > 2) scrollTo({ top: topOf(keep), behavior: 'instant' });
    cur = -1; draw();
  }
  function stop() {
    root.classList.remove('scenes'); layer.textContent = ''; dots.innerHTML = ''; S = [];
    $$('.sc').forEach(e => { e.classList.remove('sc'); e.style.removeProperty('--v'); e.style.removeProperty('--d'); });
    $$('.msgsrc').forEach(e => e.classList.remove('msgsrc')); rig.style.transform = rig.style.opacity = '';
    hero.style.removeProperty('--lamp'); hero.style.removeProperty('--h'); lastLamp = lastH = undefined;
  }
  const P = [0, 0, 0, 0, 0]; let lastLamp, lastH;
  function draw() {
    raf = 0; if (!S.length) return;
    let W = 0, best = 0, bw = -1, mix = 1; P.fill(0);
    S.forEach((s, i) => {
      const r = s.el.getBoundingClientRect(), last = i === S.length - 1;
      // d: 0 = 이 장면, 양수 = 다음에 올 장면, 음수 = 지나간 장면
      s.r = r; const d = r.top > 0 ? r.top / vh : r.bottom < vh && !last ? -(vh - r.bottom) / vh : 0, a = Math.abs(d), w = clamp(1 - a);
      const v = span(.5, .92, 1 - a);
      if (s.d !== d) { s.d = d; s.el.style.setProperty('--v', v.toFixed(3)); s.el.style.setProperty('--d', clamp(d, -1, 1).toFixed(4)); }
      W += w; for (let k = 0; k < 5; k++) P[k] += s.pose[k] * w;
      if (w > bw) { bw = w; best = i; mix = w; }
      if (s.m) {
        const t = 1 - clamp(a), o = span(.36, .7, t), go = span(.46, 1, t), b = s.m.box;
        if (o <= 0) { if (b.style.visibility !== 'hidden') b.style.visibility = 'hidden'; return; }
        const shift = last ? Math.min(0, r.top) : r.height > vh + 2 ? clamp(r.top, -(r.height - vh), 0) : 0, y = s.m.y + shift, cy = s.m.cy + shift;
        const tx = (vw / 2 - s.m.cx) * (1 - go), ty = (vh * .46 - cy) * (1 - go), k = 1 + (s.m.k - 1) * (1 - go);
        b.style.visibility = ''; b.style.opacity = o.toFixed(3);
        b.style.filter = o < 1 ? `blur(${((1 - o) * 12).toFixed(1)}px)` : '';
        b.style.transform = `translate3d(${(s.m.x + tx).toFixed(1)}px,${(y + ty).toFixed(1)}px,0) scale(${k.toFixed(4)})`;
      }
    });
    if (W > 0) for (let k = 0; k < 5; k++) P[k] /= W;
    if (vw < 981 && S[best].id === 'battery') P[0] *= 1 + mix;
    const flash = clamp((1 - mix) * 2) * .14, h = clamp(S[0].r.bottom / vh);
    rig.style.transform = `translate(-50%,0) translate3d(${(P[0] * vw / 100).toFixed(1)}px,${(P[1] * vh / 100).toFixed(1)}px,0) scale(${P[2].toFixed(4)})`;
    rig.style.opacity = clamp(P[3] + flash).toFixed(3);
    // 첫 화면 안에서만 쓰는 값이라 문서 전체(html)가 아닌 첫 화면에, 바뀐 때만 넣는다. 매 프레임 문서 전체 스타일을 다시 계산하던 것(버벅임)을 줄인다
    const lamp = P[4].toFixed(2), hv = span(.2, 1, h).toFixed(2);
    if (lamp !== lastLamp) { lastLamp = lamp; hero.style.setProperty('--lamp', lamp); }
    if (hv !== lastH) { lastH = hv; hero.style.setProperty('--h', hv); }
    rest = Math.abs(S[best].r.top) < 3 ? S[best].el : null;
    if (best !== cur) { cur = best; $$('[data-i]', dots).forEach((b, i) => b.setAttribute('aria-current', i === cur)); root.classList.toggle('scenes-in', cur > 0); }
  }
  const tick = () => { raf ||= requestAnimationFrame(draw); };

  /* 이동 */
  let anim = 0, lockTill = 0;
  function go(y) {
    cancelAnimationFrame(anim); const from = scrollY, to = clamp(y, 0, root.scrollHeight - innerHeight), t0 = performance.now(), T = clamp(520 + Math.abs(to - from) * .42, 600, 1100);
    if (Math.abs(to - from) < 2) { anim = 0; return; }
    root.classList.add('scenes-move');
    const step = t => {
      const p = clamp((t - t0) / T); scrollTo({ top: from + (to - from) * inOut(p), behavior: 'instant' });
      if (p < 1) anim = requestAnimationFrame(step); else { anim = 0; lockTill = performance.now() + 420; root.classList.remove('scenes-move'); }
    };
    anim = requestAnimationFrame(step);
  }
  const topOf = i => S[i].el.getBoundingClientRect().top + scrollY;
  // 한 번 움직이면 다음 장면. 화면보다 긴 장면은 끝까지 읽은 뒤에 넘어간다
  function move(dir) {
    const i = cur, r = S[i].el.getBoundingClientRect();
    if (dir > 0) {
      if (r.bottom > innerHeight + 6) return i === S.length - 1 || r.top <= 6 ? false : (go(topOf(i)), true);
      if (i < S.length - 1) go(topOf(i + 1)); else go(root.scrollHeight); return true;
    }
    if (scrollY + innerHeight > root.scrollHeight - 4 && r.top < -6 && r.height <= innerHeight + 2) { go(topOf(i)); return true; }
    if (r.top < -6) return false;
    if (i > 0) go(topOf(i - 1)); return true;
  }
  const busy = () => document.querySelector('dialog[open]') || $('.nav.is-open');
  if (fine) {
    let lastT = 0, lastD = 0;
    addEventListener('wheel', e => {
      if (!S.length || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || busy()) return;
      const now = performance.now(), gap = now - lastT, D = Math.abs(e.deltaY); lastT = now;
      // 트랙패드의 남은 관성은 다음 장면으로 세지 않는다
      const inertia = now < lockTill && gap < 140 && D <= lastD * 1.3 + 4; lastD = D;
      if (anim || inertia) return e.preventDefault();
      if (move(Math.sign(e.deltaY))) e.preventDefault();
    }, { passive: false });
    // 스크롤 막대로 움직이다 장면 사이에 멈추면 가까운 장면으로 맞춘다
    let idle; addEventListener('scroll', () => { clearTimeout(idle); if (anim) return; idle = setTimeout(() => {
      if (anim || !S.length || busy()) return; const s = S[cur], r = s.el.getBoundingClientRect();
      if (scrollY + innerHeight > root.scrollHeight - 4) return;
      if (r.top > 6) go(topOf(cur)); else if (r.bottom < innerHeight - 6 && cur < S.length - 1) go(r.height > innerHeight + 2 ? scrollY + r.bottom - innerHeight : topOf(cur));
    }, 260); }, { passive: true });
  }
  // 스마트폰: 빠르게 밀면 브라우저가 다음 장면으로 넘기고, 천천히 끌다 놓아도 화면의 12%를 넘으면 그 방향으로 넘긴다
  if (!fine) {
    let sy = 0, st = null, tr = [];
    addEventListener('touchstart', e => { st = null; if (anim) { cancelAnimationFrame(anim); anim = 0; root.classList.remove('scenes-move'); return; } if (!S.length || e.touches.length > 1 || busy()) return; const r = S[cur].el.getBoundingClientRect(); sy = scrollY; st = { i: cur, up: Math.abs(r.top) < 6, down: Math.abs(r.bottom - innerHeight) < 90 || r.height <= innerHeight + 2 }; tr = []; }, { passive: true });
    addEventListener('touchmove', e => { tr.push([e.touches[0].clientY, e.timeStamp]); if (tr.length > 5) tr.shift(); }, { passive: true });
    addEventListener('touchend', e => {
      if (!st || tr.length < 2) return; const a = tr[0], b = tr.at(-1), dt = e.timeStamp - a[1], v = dt ? Math.abs(b[0] - a[0]) / dt : 0, dy = scrollY - sy;
      if (v > .9 || Math.abs(dy) < vh * .12) return;
      if (dy > 0 && st.down) st.i < S.length - 1 && go(topOf(st.i + 1)); else if (dy < 0 && st.up && st.i > 0) { const p = S[st.i - 1].el.offsetHeight; go(topOf(st.i) - Math.max(innerHeight, Math.min(p, innerHeight))); }
    }, { passive: true });
  }
  addEventListener('keydown', e => {
    const dir = { PageDown: 1, ArrowDown: 1, PageUp: -1, ArrowUp: -1 }[e.key];
    if (!dir || !S.length || e.altKey || e.ctrlKey || e.metaKey || busy() || e.target.closest?.('input,textarea,select,[role=listbox]')) return;
    if (anim) return e.preventDefault(); if (move(dir)) e.preventDefault();
  });
  dots.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) go(topOf(+b.dataset.i)); });
  addEventListener('scroll', tick, { passive: true });

  let rt; const re = () => { clearTimeout(rt); rt = setTimeout(() => { if (!anim) measure(); else re(); }, 120); };
  // 스마트폰 주소창이 접히는 정도의 높이 변화로는 다시 만들지 않는다
  let w0 = innerWidth; addEventListener('resize', () => { if (innerWidth !== w0 || fine) { w0 = innerWidth; re(); } else { vh = innerHeight; tick(); } });
  measure(); const ro = new ResizeObserver(re); ro.observe($('#secs')); ro.observe(hero); if (foot) ro.observe(foot);
  $('#secs').querySelectorAll('img').forEach(i => i.complete || i.addEventListener('load', re, { once: true }));
  document.fonts?.ready.then(re);
}
