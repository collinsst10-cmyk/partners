// 목록에서 누른 차량의 사진을 첫 화면에 바로 이어서 보여준다. 주소의 차량과 같을 때만 쓴다
if (window.parent !== window && new URLSearchParams(location.search).has('dev-preview')) {
  var policy = document.createElement('meta');
  policy.httpEquiv = 'Content-Security-Policy';
  policy.content = "connect-src 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; img-src 'self' data: blob:; media-src 'self' blob:";
  document.head.appendChild(policy);
} else try {
  var p = JSON.parse(sessionStorage.getItem('car-pic') || 'null'), id = new URLSearchParams(location.search).get('id');
  sessionStorage.removeItem('car-pic');
  if (p && p.id === id && /^https?:/.test(p.src)) {
    var im = new Image(); im.alt = ''; im.src = p.src;
    var frame = document.querySelector('.skel');
    im.onload = function () {
      if (frame.isConnected) frame.hidden = false;
    };
    frame.firstElementChild.appendChild(im);
  }
} catch (e) {}
