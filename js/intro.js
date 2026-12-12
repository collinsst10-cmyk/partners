// 첫 화면 점등 연출을 볼지 화면이 그려지기 전에 정한다. 한 번 보면 7일 동안 반복하지 않는다.
(function () {
  var off = false;
  try {
    var k = 'partners-intro', v = localStorage.getItem(k), n = Date.now();
    off = v === 'off' || n - (+v || 0) < 6048e5;
    if (!off) localStorage.setItem(k, n);
  } catch (e) { /* 저장소를 쓸 수 없으면 그대로 재생 */ }
  if (!off) document.documentElement.classList.add('intro');
})();
