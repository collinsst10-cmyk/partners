// 사진 문구(하단 캡션): 구도와 등록한 차량 정보로 한두 줄을 만들어 PHOTO STUDIO 글자 레이어(g:'cap')로 넣는다.
// 등록하지 않은 정보는 쓰지 않는다(FSD는 '적용 확인'일 때만). 기타 사진은 자동 문구가 없다.
// 레이어는 일반 글자 레이어라 PC PHOTO STUDIO에서도 고칠 수 있다. capA: true 규칙 자동 문구(구도를 바꾸면 다시 만든다), 'ai' AI가 사진을 보고 쓴 문구
import { layer } from './studio-text.js';
import { SHOTS, FLAW } from '../../js/core/shots.js';
import { num } from '../../js/core/util.js';

export const CAP = 'cap';
const ok = v => v !== null && v !== undefined && v !== '';
const dot = (...a) => a.filter(Boolean).join(' · ');

// 자동 문구. m: { shot, category, note }, v: 차량 등록 정보. 없으면 ''
export function autoCaption(m = {}, v = {}, cover = false) {
  // 핵심만: 한 줄. 외관은 대표 사진(첫 장)에만 차량명, 구도 이름만 되풀이하는 문구는 넣지 않는다(AI가 찾은 장면만)
  const s = SHOTS[m.shot], t = v.tesla || {}, ev = v.ev || {};
  const name = [v.model, v.trim].filter(Boolean).join(' ');
  const hw = ['HW2.5', 'HW3', 'HW4'].includes(t.hw) ? `하드웨어 ${t.hw}` : '';
  const ap = t.ap === 'basic' ? '기본 오토파일럿' : t.applied === 'yes' ? { fsd: 'FSD 적용 차량', eap: '향상된 오토파일럿(EAP) 적용' }[t.ap] || '' : '';
  let a = '', b = '';
  if (m.category === FLAW || s?.g === 'cond') a = (m.note || '').trim() || s?.label || '';
  else if (!s || !s.g) return '';
  else if (s.g === 'ext' && m.shot !== 'wheel') a = cover ? name : '';
  else if (m.shot === 'display') a = ap || hw;
  else if (m.shot === 'battery') a = dot(ok(ev.soh) && `배터리 SOH ${ev.soh}%`, ok(ev.range) && `완충 ${num(ev.range)}km`);
  else if (m.shot === 'steer') a = ap;
  return [a, b].filter(Boolean).join('\n');
}

// 지금 사진의 문구. has: 문구 레이어가 있는지, auto: 자동 문구 그대로인지
export function capOf(ed) {
  const L = (ed?.tx || []).filter(l => l.g === CAP && l.kind !== 'box');
  return { has: L.length > 0, auto: L.length > 0 && L.every(l => l.capA), ai: L.length > 0 && L[0].capA === 'ai', text: L.map(l => l.text).join('\n') };
}

// 휴대폰 목록에서도 읽히는 크기(사진 가로 1000px 기준). 예전 크기로 넣은 문구는 열 때 이 크기로 다시 만든다
export const CAP_SIZE = 56;
export const capOld = ed => (ed?.tx || []).some(l => l.g === CAP && l.kind !== 'box' && l.weight === 600 && l.size === 38);
// 문구를 넣거나 바꾼다. 빈 글이면 뺀다. 두 줄까지(첫 줄 굵게, 둘째 줄 작게). 아래를 살짝 어둡게 깔아 어떤 사진에서도 읽힌다
export function setCaption(ed, text, auto = false) {
  const keep = (ed.tx || []).filter(L => L.g !== CAP);
  const [a, b] = String(text || '').split('\n').map(s => s.trim()).filter(Boolean);
  if (!a) { ed.tx = keep; return ed; }
  const base = { kind: 'text', g: CAP, capA: auto === 'ai' ? 'ai' : !!auto, font: 'tesla', align: 'left', x: .5, w: .9, color: '#FFFFFF' };
  ed.tx = [...keep,
    layer({ kind: 'box', g: CAP, x: .5, y: .85, w: 1, hh: .3, bg: '#05070D', bgA: .85, grad: true, rad: 0 }),
    layer({ ...base, text: a.slice(0, 40), y: b ? .865 : .92, size: CAP_SIZE, weight: 700, shadow: 8 }),
    ...(b ? [layer({ ...base, text: b.slice(0, 60), y: .935, size: 32, weight: 500, color: '#E5E7EB', shadow: 6 })] : [])];
  return ed;
}

// 캔버스에 그리기 전에 글꼴을 불러 둔다. 영문·숫자는 Montserrat(테슬라 Gotham과 비슷한 기하학 고딕), 한글은 사이트 글꼴 Pretendard가 맡는다.
// Pretendard는 글자별로 나눠 받으므로 그 문구의 글자로 부른다. 못 불러오면 기본 고딕으로 그린다
const MONT = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700&display=swap';
export function capFonts(text = '') {
  if (typeof document === 'undefined') return Promise.resolve();
  if (!document.querySelector(`link[href="${MONT}"]`)) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: MONT }));
  const css = [...document.styleSheets].find(s => s.href === MONT), ready = css ? Promise.resolve() : new Promise(r => { const l = document.querySelector(`link[href="${MONT}"]`); l.addEventListener('load', r, { once: true }); l.addEventListener('error', r, { once: true }); setTimeout(r, 3000); });
  const t = `${text}가A1·%`;
  return ready.then(() => Promise.all(['400', '600', '700'].flatMap(w => [document.fonts?.load(`${w} 40px "Pretendard Variable"`, t), document.fonts?.load(`${w} 40px Montserrat`, t)]))).catch(() => {});
}
