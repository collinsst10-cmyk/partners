// 첫 화면 점등 연출을 볼지 화면이 그려지기 전에 정한다. 방문(탭)마다 한 번만 보이고, 다른 메뉴에 갔다가 HOME으로 돌아올 때는 반복하지 않는다.
(function () {
  var off = false;
  try {
    var k = 'partners-intro';
    off = localStorage.getItem(k) === 'off' || !!sessionStorage.getItem(k);
    if (!off) sessionStorage.setItem(k, '1');
  } catch (e) { /* 저장소를 쓸 수 없으면 그대로 재생 */ }
  if (!off) document.documentElement.classList.add('intro');
})();
