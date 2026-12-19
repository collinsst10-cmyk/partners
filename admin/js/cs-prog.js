// 기다리는 동안 작업 현황 표시(v5.8): 단계마다 구역을 나누고 지금 구역이 차오른다. AI 한 번 호출은 서버가 중간 진행을 알려 주지 않으므로,
// 단계 이동은 실제 시점에, 구역 안 채움과 %는 보통 걸리는 시간 기준 예상으로 보여 준다(끝나기 전에는 95%를 넘지 않는다).
// steps: [[이름, 이 단계가 끝나는 전체 %]]. 반환: { step(i) 실제 단계 이동, done() 지우기 }
export function waitBar(host, steps, secs = 30) {
  if (!host) return { step() {}, done() {} };
  let cur = 0, from = 0, tS = Date.now(), tm = 0;
  host.hidden = false; host.classList.add('cswb');
  host.innerHTML = `<ol class="cswb-steps">${steps.map((s, i) => `<li><span class="cswb-n">${i + 1}</span><b>${s[0]}</b><span class="cswb-bar"><i></i></span></li>`).join('')}</ol><em class="cswb-pct" aria-live="off"></em>`;
  const li = [...host.querySelectorAll('li')], pctEl = host.querySelector('.cswb-pct');
  const tick = () => {
    const hi = steps[cur][1], lo = cur ? steps[cur - 1][1] : 0, base = Math.max(from, lo), span = Math.max(2, secs * (hi - lo) / 100), el = (Date.now() - tS) / 1000;
    const pct = Math.min(95, Math.round(base + (hi - base) * (1 - Math.exp(-1.6 * el / span))));
    li.forEach((x, i) => { x.className = i < cur ? 'is-done' : i === cur ? 'is-on' : ''; x.querySelector('.cswb-n').textContent = i < cur ? '✓' : i + 1; x.querySelector('i').style.width = `${i < cur ? 100 : i === cur ? Math.max(4, Math.round((pct - lo) / Math.max(1, hi - lo) * 100)) : 0}%`; });
    pctEl.textContent = `${pct}%`; host.setAttribute('aria-label', `${steps[cur][0]} ${pct}%`);
    return pct;
  };
  tick(); tm = setInterval(tick, 400);
  return {
    step(i) { if (i <= cur || i >= steps.length) return; from = tick(); cur = i; tS = Date.now(); tick(); },
    done() { clearInterval(tm); host.classList.remove('cswb'); host.innerHTML = ''; host.hidden = true; host.removeAttribute('aria-label'); },
  };
}
