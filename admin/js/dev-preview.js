import { $, $$, html, set } from '../../js/core/util.js';
import { SAMPLE_ID, sampleDetail } from './dev-preview-data.js';

const SCREENS = { car: { label: '매물 상세조회', path: '../car/?preview=1&dev-preview=1', sample: sampleDetail } };
let profileTask; // 운영관리 › 대표 프로필 공개 항목(이름·직함)을 미리보기에도 그대로 쓴다
const SIZES = { small: [360, 640], standard: [390, 844], large: [430, 932] };
const SECTIONS = [['first', 'HOME'], ['why', '대표 추천'], ['opts', '주요 옵션'], ['price', 'MARKET VALUE'], ['video', '차량 영상'], ['check', '대표 직접 점검'], ['hist', '차량 과거 이력'], ['docs', '성능·상태점검'], ['spec', '차량 상세정보']];

export default function (box, { alive }) {
  set(box, html`<link rel="stylesheet" href="${new URL('../dev-preview.css', import.meta.url).href}"><div class="devpv">
    <aside class="devpv__settings" aria-label="테스트 설정"><h1>개발 미리보기</h1><p>가상 자료 · 실제 접수 없음</p>
      <label>화면<select name="screen">${Object.entries(SCREENS).map(([key, x]) => html`<option value="${key}">${x.label}</option>`)}</select></label>
      <label>테스트 차량<select name="vehicle"><option value="${SAMPLE_ID}">Model 3 Highland Long Range</option></select></label>
      <label>모바일 규격<select name="size"><option value="small">소형 · 360 × 640</option><option value="standard" selected>표준 · 390 × 844</option><option value="large">대형 · 430 × 932</option></select></label>
      <label>테스트 데이터<select name="state"><option value="complete">정상 데이터</option><option value="partial">일부 데이터 누락</option><option value="empty">데이터 없음</option></select></label>
      <nav aria-label="상세조회 섹션">${SECTIONS.map(([key, label]) => html`<button type="button" data-section="${key}" disabled>${label}</button>`)}</nav>
    </aside>
    <div class="devpv__stage"><div class="devpv__phone"><iframe title="고객용 차량 상세 미리보기" sandbox="allow-scripts allow-same-origin allow-forms" referrerpolicy="same-origin"></iframe></div></div>
  </div>`);
  const stage = $('.devpv__stage', box), phone = $('.devpv__phone', box), frame = $('iframe', box), select = key => $(`[name="${key}"]`, box);
  const buttons = $$('[data-section]', box);
  function fit() {
    const [width, height] = SIZES[select('size').value];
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
  select('size').onchange = fit;
  select('vehicle').onchange = select('state').onchange = send;
  select('screen').onchange = () => { previewRoot = null; sync(); frame.src = SCREENS[select('screen').value].path; };
  addEventListener('message', ready);
  const resize = new ResizeObserver(fit);
  resize.observe(stage);

  frame.src = SCREENS.car.path;
  return () => { resize.disconnect(); sections?.disconnect(); removeEventListener('message', ready); };
}
