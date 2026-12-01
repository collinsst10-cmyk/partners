// 관리자로 로그인한 기기에서 첫 화면을 열면 관리자 화면으로 보낸다. 고객 기기에는 표시값이 없어 아무 일도 하지 않는다.
// 이것은 편의 기능일 뿐이며, 실제 권한은 로그인과 보안 규칙이 확인한다.
(function () {
  try {
    if (window.parent !== window || localStorage.getItem('partners-admin') !== '1') return;
    // 관리자 화면에서 '고객 화면'을 고른 경우에는 이 탭에서 계속 고객 화면을 본다
    if (new URLSearchParams(location.search).get('view') === 'customer') sessionStorage.setItem('partners-view', 'customer');
    if (sessionStorage.getItem('partners-view') === 'customer' || location.hash.length > 1) return;
    location.replace('admin/');
  } catch (e) { /* 저장소를 쓸 수 없는 브라우저에서는 고객 화면을 그대로 보여준다 */ }
})();
