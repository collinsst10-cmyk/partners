// 첫 화면 차량의 크기: 글자 아래에 실제로 남은 공간을 넘지 않게 한다.
// 화면 높이, 글꼴, 관리자가 바꾼 문구 길이가 어떻게 달라져도 차가 글자를 덮지 않는다.
export function fitRig() {
  const hero = document.querySelector('#top'), stage = document.querySelector('.hero__stage'), rig = document.querySelector('#heroRig');
  if (!hero || !stage || !rig) return;
  const cs = getComputedStyle(rig), h = stage.offsetHeight, bottom = parseFloat(cs.getPropertyValue('--rb-k')) * h + parseFloat(cs.getPropertyValue('--rb-o'));
  hero.style.setProperty('--rig-max', `${Math.max(120, Math.floor(h - bottom - (innerWidth > 980 ? 26 : 16)))}px`);
  hero.style.setProperty('--rig-w', `${rig.offsetWidth}px`);
}
export function watchRig() {
  fitRig();
  if (window.ResizeObserver) new ResizeObserver(fitRig).observe(document.querySelector('.hero__stage'));
  addEventListener('resize', fitRig);
}
