import { $, $$, html, raw, set } from '../../js/core/util.js';
import { SAMPLE_ID, SAMPLE_Y, SAMPLE_YJ, sampleDetail } from './dev-preview-data.js';

// 고객 화면은 예시 모드(demo=1)로 연다. 예시 자료는 이 프레임의 탭 메모리에만 있고, 접수·저장은 실제로 일어나지 않는다.
// 예시 모드는 관리자 로그인 표시(partners-admin)가 있는 기기에서만 켜지므로 고객은 볼 수 없다.
const SCREENS = {
  home: { label: 'HOME', path: '../?demo=1' },
  cars: { label: '매물조회', path: '../cars/?demo=1' },
  car: { label: '매물 상세조회', path: '../car/?preview=1&dev-preview=1', full: '../car/?id=demo0car00&demo=1', sample: sampleDetail },
  contact: { label: '상담문의', path: '../contact/?demo=1' },
  wish: { label: '관심차량', path: '../cars/?wish=1&demo=1' },
  sell: { label: '내 차 판매', path: '../sell/?demo=1' },
  club: { label: 'MEMBERS', path: '../club/?demo=1' },
  care: { label: '사후관리', path: '../care/?demo=1' },
};
// 입장: 예시 회원(구매 인증)으로 볼지 일반 고객으로 볼지. 이 탭에 기억해 프레임·전체 화면의 모든 고객 화면에 같이 적용한다(js/core/member.js 와 같은 키)
const ROLE = 'demo-member';
const role = () => { try { return sessionStorage.getItem(ROLE) === 'guest' ? 'guest' : 'verified'; } catch { return 'verified'; } };
let profileTask; // 운영관리 › 대표 프로필 공개 항목(이름·직함)을 미리보기에도 그대로 쓴다
// 기기 화면 크기(CSS px). 브라우저로 보면 주소창·상태 표시줄만큼 높이가 줄어든다(iOS Safari 약 193, 안드로이드 Chrome 약 128).
const DEVICES = [
  ['se', 'iPhone SE', 375, 667, 'ios'], ['mini', 'iPhone 13 mini', 375, 812, 'ios'], ['ip', 'iPhone 15 · 16', 393, 852, 'ios'],
  ['ipmax', 'iPhone 15 Pro Max', 430, 932, 'ios'], ['ip16max', 'iPhone 16 Pro Max', 440, 956, 'ios'],
  ['a', 'Galaxy A 보급형', 360, 800, 'and'], ['s', 'Galaxy S24', 360, 780, 'and'], ['ultra', 'Galaxy S24 Ultra', 384, 824, 'and'],
  ['flip', 'Galaxy Z Flip', 360, 764, 'and'], ['fold', 'Galaxy Z Fold 펼침', 984, 1016, 'and'], ['min', '최소 화면', 320, 640, 'and'],
];
const BARS = { ios: 193, and: 128 };
const SECTIONS = [['first', 'HOME'], ['why', '대표 추천'], ['opts', '주요 옵션'], ['price', 'MARKET VALUE'], ['video', '차량 영상'], ['check', '대표 직접 점검'], ['hist', '차량 과거 이력'], ['spec', '차량 상세정보']];

export default function (box, { alive }) {
  set(box, html`<link rel="stylesheet" href="${new URL('../dev-preview.css', import.meta.url).href}"><div class="devpv">
    <aside class="devpv__settings" aria-label="테스트 설정"><h1>개발 미리보기</h1><p>예시 자료 · 실제 접수 없음 · 고객에게는 보이지 않음</p>
      <button type="button" class="devpv__full" data-full>이 휴대폰에서 전체 화면으로 보기</button>
      <label>화면<select name="screen">${Object.entries(SCREENS).map(([key, x]) => html`<option value="${key}">${x.label}</option>`)}</select></label>
      <label>입장<select name="role"><option value="verified" ${role() === 'verified' ? raw('selected') : ''}>MEMBERS 회원 입장</option><option value="guest" ${role() === 'guest' ? raw('selected') : ''}>일반 고객 입장</option></select></label>
      <label>보기<select name="bar"><option value="app">앱 화면</option><option value="web">브라우저 화면</option></select></label>
      <label class="devpv__dev">기기<select name="size">${DEVICES.map(([k, n, w, h]) => html`<option value="${k}" ${k === 'ip' ? raw('selected') : ''}>${n} · ${w}×${h}</option>`)}</select></label>
      <label data-car>테스트 차량<select name="vehicle"><option value="${SAMPLE_ID}">Model 3 Highland</option><option value="${SAMPLE_Y}">Model Y 구형 · 탑뷰 점검</option><option value="${SAMPLE_YJ}">Model Y 주니퍼 · 탑뷰 점검</option></select></label>
      <label data-car>테스트 데이터<select name="state"><option value="complete">정상 데이터</option><option value="partial">일부 데이터 누락</option><option value="empty">데이터 없음</option></select></label>
      <nav data-car aria-label="상세조회 섹션">${SECTIONS.map(([key, label]) => html`<button type="button" data-section="${key}" disabled>${label}</button>`)}</nav>
    </aside>
    <div class="devpv__stage"><div class="devpv__phone"><iframe title="고객 화면 미리보기" sandbox="allow-scripts allow-same-origin allow-forms" referrerpolicy="same-origin"></iframe></div></div>
  </div>`);
  const stage = $('.devpv__stage', box), phone = $('.devpv__phone', box), frame = $('iframe', box), select = key => $(`[name="${key}"]`, box);
  const buttons = $$('[data-section]', box);
  function fit() {
    const [, , width, full, os] = DEVICES.find(d => d[0] === select('size').value);
    const height = full - (select('bar').value === 'web' ? BARS[os] : 0);
    const scale = Math.min(1, (stage.clientWidth - 20) / width, (stage.clientHeight - 20) / height);
    if (scale <= 0) return;
    Object.assign(phone.style, { width: `${width * scale}px`, height: `${height * scale}px` });
    Object.assign(frame.style, { width: `${width}px`, height: `${height}px`, transform: `scale(${scale})` });
  }
  let previewRoot, sections;
  function sync() {
    const visible = previewRoot?.querySelector('.sx:not([inert])')?.dataset.k;
    const present = new Set(Array.from(previewRoot?.querySelectorAll('.sx') || [], section => section.dataset.k));
    buttons.forEach(b => {
      b.disabled = !present.has(b.dataset.section);
      if (visible === b.dataset.section) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
  }
  async function send() {
    if (!previewRoot) return;
    const profile = await (profileTask ??= import('../../js/core/public-api.js').then(m => m.getRepresentativeProfile()).catch(() => null));
    if (!previewRoot) return;
    for (const dialog of frame.contentDocument.querySelectorAll('dialog[open]')) dialog.close();
    const screen = SCREENS[select('screen').value];
    frame.contentWindow.postMessage({ ...screen.sample(select('state').value, select('vehicle').value), profile, type: 'partners-preview' }, location.origin);
  }
  function ready(event) {
    if (!alive() || event.origin !== location.origin || event.source !== frame.contentWindow || event.data?.type !== 'partners-preview-ready') return;
    previewRoot = frame.contentDocument.querySelector('#root');
    sections?.disconnect();
    sections = new MutationObserver(sync);
    sections.observe(previewRoot, { subtree: true, childList: true, attributes: true, attributeFilter: ['inert'] });
    frame.contentDocument.documentElement.style.scrollbarWidth = 'none';
    send();
  }
  buttons.forEach(b => { b.onclick = () => {
    const index = Array.from(previewRoot.querySelectorAll('.sx')).findIndex(section => section.dataset.k === b.dataset.section);
    if (index >= 0) previewRoot._go?.(index);
  }; });
  select('size').onchange = select('bar').onchange = fit;
  select('vehicle').onchange = select('state').onchange = send;
  const open = () => {
    const key = select('screen').value;
    previewRoot = null; sync(); $$('[data-car]', box).forEach(el => { el.hidden = key !== 'car'; });
    frame.src = SCREENS[key].path;
  };
  // 프레임 안에서 다른 화면으로 옮겨 가도 스크롤 막대가 너비를 차지하지 않게 한다
  frame.addEventListener('load', () => { try { frame.contentDocument.documentElement.style.scrollbarWidth = 'none'; } catch {} select('role').value = role(); });
  select('screen').onchange = open;
  select('role').onchange = () => { try { sessionStorage.setItem(ROLE, select('role').value); } catch {} open(); };
  // 프레임 없이 이 기기에서 실제 고객처럼 쓴다. 떠 있는 작은 버튼으로 화면을 옮기거나 업무앱으로 돌아온다(js/core/demo.js)
  $('[data-full]', box).onclick = () => {
    const x = SCREENS[select('screen').value];
    try { sessionStorage.setItem('partners-demo-full', location.href); } catch {}
    location.href = new URL(x.full || x.path, location.href).href;
  };
  addEventListener('message', ready);
  const resize = new ResizeObserver(fit);
  resize.observe(stage);

  fit(); open();
  return () => { resize.disconnect(); sections?.disconnect(); removeEventListener('message', ready); };
}
