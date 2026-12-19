// 기다리는 동안 작업률·현재 단계 표시(v4.96). AI 한 번 호출은 서버가 중간 진행을 알려 주지 않으므로, 단계는 실제 시점에 바꾸고 %는 보통 걸리는 시간 기준 '예상'으로 보여 준다(끝나기 전에는 95%를 넘지 않는다).
// steps: [[이름, 이 단계가 끝나는 %]]. 반환: { step(i) 실제 단계 이동, done() 지우기 }
export function waitBar(host, steps, secs = 30) {
  if (!host) return { step() {}, done() {} };
  const t0 = Date.now(); let cur = 0, from = 0, tS = t0, tm = 0;
  host.hidden = false; host.classList.add('cswb');
  host.innerHTML = `<span class="cswb-top"><b></b><em></em></span><span class="cswb-bar"><i></i></span><ol class="cswb-steps">${steps.map(s => `<li>${s[0]}</li>`).join('')}</ol>`;
  const q = s => host.querySelector(s), li = [...host.querySelectorAll('li')];
  const tick = () => {
    const hi = steps[cur][1], lo = cur ? steps[cur - 1][1] : 0, span = Math.max(2, secs * (hi - lo) / 100), el = (Date.now() - tS) / 1000;
    const pct = Math.min(95, Math.round(Math.max(from, lo) + (hi - Math.max(from, lo)) * (1 - Math.exp(-1.6 * el / span)))), sec = Math.round((Date.now() - t0) / 1000);
    q('b').textContent = `${cur + 1}/${steps.length} ${steps[cur][0]}`; q('em').textContent = `예상 ${pct}% · ${sec}초 지남`; q('i').style.width = `${pct}%`;
    li.forEach((x, i) => { x.className = i < cur ? 'is-done' : i === cur ? 'is-on' : ''; });
    return pct;
  };
  tick(); tm = setInterval(tick, 500);
  return {
    step(i) { if (i <= cur || i >= steps.length) return; from = tick(); cur = i; tS = Date.now(); tick(); },
    done() { clearInterval(tm); host.classList.remove('cswb'); host.innerHTML = ''; host.hidden = true; },
  };
}
