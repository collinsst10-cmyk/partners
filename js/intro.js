// 첫 화면 점등 연출을 볼지 화면이 그려지기 전에 정한다. 한 번 보면 7일 동안 반복하지 않는다.
(function () {
  var off = false;
  try {
    var k = 'partners-intro', v = localStorage.getItem(k), n = Date.now();
    off = v === 'off' || n - (+v || 0) < 6048e5;
    if (!off) localStorage.setItem(k, n);
  } catch (e) { /* 저장소를 쓸 수 없으면 그대로 재생 */ }
  if (!off) document.documentElement.classList.add('intro');
  // 로딩 화면은 앱·사이트를 처음 열 때(이번 방문에 한 번)만 보여 준다
  try { if (sessionStorage.getItem('partners-splash')) document.documentElement.classList.add('nosplash'); else sessionStorage.setItem('partners-splash', '1'); } catch (e) {}
})();
