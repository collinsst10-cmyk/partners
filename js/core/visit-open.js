// 방문예약: 차량 상세·상담문의·HOME 등 모든 입구가 같은 창(visit-booking.js)을 연다
import { $, html, set } from './util.js';
import { sheet } from './asksheet.js';
import { to } from './site.js';

const css = () => {
  if (document.querySelector('link[href$="css/visit.css"]')) return Promise.resolve();
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = to('css/visit.css');
  document.head.append(l);
  return new Promise(r => { l.onload = l.onerror = r; });
};

// 이미 열린 창(s)에 예약 화면을 채운다. 키보드가 올라오면 보이는 높이에 맞춘다
export async function mountVisit(s, opt) {
  s.d.classList.add('visit-sheet');
  const viewport = window.visualViewport;
  const fit = () => {
    const keyboard = viewport?.scale === 1 && viewport.height < window.innerHeight - 80;
    s.d.style.setProperty('--visit-height', keyboard ? `${viewport.height}px` : '100dvh');
    s.d.style.setProperty('--visit-top', keyboard ? `${viewport.offsetTop}px` : '0px');
  };
  viewport?.addEventListener('resize', fit);
  viewport?.addEventListener('scroll', fit);
  s.d.addEventListener('close', () => { viewport?.removeEventListener('resize', fit); viewport?.removeEventListener('scroll', fit); }, { once: true });
  fit();
  const box = $('.wsh__body', s.d);
  try {
    const [{ visitBooking }] = await Promise.all([import('./visit-booking.js'), css()]);
    if (s.d.open) visitBooking(box, { media: [], ...opt, close: s.close });
  } catch {
    set(box, html`<p role="alert">예약 화면을 열지 못했습니다. 다시 열거나 아래로 문의해 주세요.</p>${opt.contact || ''}`);
  }
}

// 차량 상세 밖에서 여는 창. 휴대폰 뒤로 가기로 닫힌다
export async function openVisit(opt) {
  await css();
  const s = sheet('방문예약', b => set(b, html`<p role="status">예약 화면을 불러오는 중입니다.</p>`));
  history.pushState({ visitSheet: 1 }, '');
  const pop = () => s.close(); addEventListener('popstate', pop, { once: true });
  s.d.addEventListener('close', () => { removeEventListener('popstate', pop); if (history.state?.visitSheet) history.back(); opt.onClose?.(); }, { once: true });
  await mountVisit(s, opt);
  return s;
}
