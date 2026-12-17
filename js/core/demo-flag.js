// 예시 미리보기가 켜져 있는지 정한다. 주소에 demo=1 을 붙여 연 탭(또는 프레임)에서만 켜지고, demo=0 이나 '끝내기'로 끈다.
// 시연용(v4.53): 업무앱 로그인과 상관없이 어느 기기에서나 켜진다. 예시는 지어낸 자료만 이 탭의 메모리에서 읽고 쓰며 실제 서버 자료를 읽지 않는다.
// 고객이 링크 없이 우연히 켤 수 없고, 켜지면 화면 맨 위 '예시 미리보기' 띠(또는 오른쪽 '예시' 탭)로 알린다.
const NAME = 'partners-demo', q = new URLSearchParams(location.search).get('demo');

export const canDemo = true;
// 창 이름은 탭과 프레임마다 따로 있어, 미리보기 프레임에서 켜도 바깥 관리자 화면은 실제 자료를 그대로 쓴다
if (q === '1') window.name = NAME;
if (q === '0' && window.name === NAME) window.name = '';
export const demo = window.name === NAME;
