// 예시 미리보기가 켜져 있는지 정한다. 이 탭(또는 이 프레임)에서만 켜지며, 고객 기기에서는 주소에 demo=1 을 붙여도 켜지지 않는다.
// 관리자 로그인을 한 기기인지는 편의를 위한 표시일 뿐 권한이 아니다. 예시에는 실제 자료가 들어 있지 않다.
const NAME = 'partners-demo', q = new URLSearchParams(location.search).get('demo');
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const hint = () => { try { return localStorage.getItem('partners-admin') === '1'; } catch { return false; } };

export const canDemo = local || hint();
// 창 이름은 탭과 프레임마다 따로 있어, 미리보기 프레임에서 켜도 바깥 관리자 화면은 실제 자료를 그대로 쓴다
if (q === '1' && canDemo) window.name = NAME;
if (q === '0' && window.name === NAME) window.name = '';
export const demo = canDemo && window.name === NAME;
